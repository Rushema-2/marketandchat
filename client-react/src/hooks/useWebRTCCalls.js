import { useCallback, useEffect, useRef, useState } from 'react'

const rtcConfig = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
  ],
}

export default function useWebRTCCalls(socket) {
  const [incomingCall, setIncomingCall] = useState(null)
  const [callType, setCallType] = useState(null)
  const [callStatus, setCallStatus] = useState('')
  const [localStream, setLocalStream] = useState(null)
  const [remoteStream, setRemoteStream] = useState(null)

  const peerConnectionRef = useRef(null)
  const localStreamRef = useRef(null)
  const remoteStreamRef = useRef(null)
  const callSocketIdRef = useRef(null)
  const pendingLocalIceRef = useRef([])
  const pendingRemoteIceRef = useRef([])
  const iceReadyRef = useRef(false)
  const callAttemptRef = useRef(0)
  const incomingCallRef = useRef(null)

  const localVideoRef = useRef(null)
  const remoteVideoRef = useRef(null)
  const remoteAudioRef = useRef(null)

  const cleanupCall = useCallback((status = 'Call ended') => {
    callAttemptRef.current += 1
    pendingLocalIceRef.current = []
    pendingRemoteIceRef.current = []
    iceReadyRef.current = false

    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((track) => track.stop())
      localStreamRef.current = null
    }

    if (peerConnectionRef.current) {
      peerConnectionRef.current.close()
      peerConnectionRef.current = null
    }

    remoteStreamRef.current = null
    callSocketIdRef.current = null

    setLocalStream(null)
    setRemoteStream(null)
    incomingCallRef.current = null
    setIncomingCall(null)
    setCallType(null)
    setCallStatus(status)
  }, [])

  const flushPendingIce = useCallback(() => {
    if (!socket?.connected || !iceReadyRef.current || !callSocketIdRef.current) {
      return
    }

    const targetSocketId = callSocketIdRef.current
    const candidates = pendingLocalIceRef.current.splice(0)

    candidates.forEach((candidate) => {
      socket.emit('iceCandidate', {
        candidate,
        targetSocketId,
      })
    })
  }, [socket])

  const createPeerConnection = useCallback(() => {
    const pc = new RTCPeerConnection(rtcConfig)

    pc.onicecandidate = (event) => {
      if (!event.candidate || peerConnectionRef.current !== pc) return

      const candidate = event.candidate.toJSON()

      if (!iceReadyRef.current || !callSocketIdRef.current) {
        pendingLocalIceRef.current.push(candidate)
        return
      }

      socket?.emit('iceCandidate', {
        candidate,
        targetSocketId: callSocketIdRef.current,
      })
    }

    pc.ontrack = (event) => {
      if (peerConnectionRef.current !== pc) return

      const stream = event.streams?.[0]

      if (stream) {
        remoteStreamRef.current = stream
        setRemoteStream(stream)
      }
    }

    pc.onconnectionstatechange = () => {
      if (peerConnectionRef.current !== pc) return

      if (pc.connectionState === 'connected') {
        setCallStatus('Call connected')
      } else if (pc.connectionState === 'failed') {
        cleanupCall('Call connection failed')
      } else if (pc.connectionState === 'disconnected') {
        setCallStatus('Connection interrupted...')
      }
    }

    peerConnectionRef.current = pc
    return pc
  }, [socket, cleanupCall])

  const startCall = useCallback(async (targetUserId, conversationId, type) => {
    if (!socket?.connected) {
      setCallStatus('Chat connection is not ready')
      return
    }

    if (!targetUserId || !conversationId || !['audio', 'video'].includes(type)) {
      setCallStatus('Unable to start this call')
      return
    }

    if (peerConnectionRef.current || localStreamRef.current || callType) {
      setCallStatus('Another call is already in progress')
      return
    }

    if (!navigator.mediaDevices?.getUserMedia) {
      setCallStatus('Calls require a supported browser and a secure connection')
      return
    }

    const attemptId = ++callAttemptRef.current
    setCallType(type)
    setCallStatus('Preparing your call...')

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: type === 'video',
      })

      if (attemptId !== callAttemptRef.current) {
        stream.getTracks().forEach((track) => track.stop())
        return
      }

      localStreamRef.current = stream
      setLocalStream(stream)

      const pc = createPeerConnection()
      stream.getTracks().forEach((track) => pc.addTrack(track, stream))

      setCallStatus('Calling...')

      const offer = await pc.createOffer()

      if (attemptId !== callAttemptRef.current || peerConnectionRef.current !== pc) {
        return
      }

      await pc.setLocalDescription(offer)

      if (attemptId !== callAttemptRef.current || peerConnectionRef.current !== pc) {
        return
      }

      socket.emit('callOffer', {
        targetUserId,
        conversationId,
        offer,
        callType: type,
      })
    } catch (error) {
      console.error('Start call error:', error)

      if (attemptId === callAttemptRef.current) {
        cleanupCall(
          error.name === 'NotAllowedError'
            ? 'Microphone or camera permission was denied'
            : 'Could not start the call'
        )
      }
    }
  }, [socket, callType, createPeerConnection, cleanupCall])

  const acceptCall = useCallback(async () => {
    if (!socket?.connected || !incomingCall) return

    const call = incomingCall
    const attemptId = ++callAttemptRef.current
    setCallStatus('Connecting...')

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: call.callType === 'video',
      })

      if (attemptId !== callAttemptRef.current) {
        stream.getTracks().forEach((track) => track.stop())
        return
      }

      localStreamRef.current = stream
      setLocalStream(stream)
      setCallType(call.callType)

      const pc = createPeerConnection()
      stream.getTracks().forEach((track) => pc.addTrack(track, stream))

      callSocketIdRef.current = String(call.callId)

      await pc.setRemoteDescription(new RTCSessionDescription(call.offer))

      if (attemptId !== callAttemptRef.current || peerConnectionRef.current !== pc) {
        return
      }

      const answer = await pc.createAnswer()

      if (attemptId !== callAttemptRef.current || peerConnectionRef.current !== pc) {
        return
      }

      await pc.setLocalDescription(answer)

      if (attemptId !== callAttemptRef.current || peerConnectionRef.current !== pc) {
        return
      }

      socket.emit('acceptCall', {
        callerSocketId: call.callId,
        answer,
      })

      iceReadyRef.current = true
      flushPendingIce()
      setIncomingCall(null)
      setCallStatus('Call connecting...')
    } catch (error) {
      console.error('Accept call error:', error)

      if (attemptId === callAttemptRef.current) {
        socket.emit('rejectCall', { callerSocketId: call.callId })
        cleanupCall('Could not accept the call')
      }
    }
  }, [socket, incomingCall, createPeerConnection, flushPendingIce, cleanupCall])

  const rejectCall = useCallback(() => {
    if (incomingCall && socket?.connected) {
      socket.emit('rejectCall', {
        callerSocketId: incomingCall.callId,
      })
    }

    cleanupCall('Call declined')
  }, [socket, incomingCall, cleanupCall])

  const endCall = useCallback(() => {
    if (socket?.connected && callSocketIdRef.current) {
      socket.emit('endCall', {
        targetSocketId: callSocketIdRef.current,
      })
    }

    cleanupCall('Call ended')
  }, [socket, cleanupCall])

  useEffect(() => {
    if (!localVideoRef.current) return
    localVideoRef.current.srcObject = localStream || null
  }, [localStream])

  useEffect(() => {
    if (callType === 'video') {
      if (remoteVideoRef.current) {
        remoteVideoRef.current.srcObject = remoteStream || null
      }
      if (remoteAudioRef.current) {
        remoteAudioRef.current.srcObject = null
      }
    } else {
      if (remoteAudioRef.current) {
        remoteAudioRef.current.srcObject = remoteStream || null
      }
      if (remoteVideoRef.current) {
        remoteVideoRef.current.srcObject = null
      }
    }
  }, [remoteStream, callType])

  useEffect(() => {
    if (!socket) return undefined

    const handleIncomingCall = (data) => {
      if (
        !data?.offer ||
        !data?.callId ||
        !data?.callerId ||
        !['audio', 'video'].includes(data.callType)
      ) {
        return
      }

      if (peerConnectionRef.current || incomingCallRef.current) {
        socket.emit('rejectCall', { callerSocketId: data.callId })
        return
      }

      callSocketIdRef.current = String(data.callId)
      incomingCallRef.current = data
      setIncomingCall(data)
      setCallType(data.callType)
      setCallStatus(`Incoming ${data.callType} call`)
    }

    const handleCallAccepted = async (data) => {
      const pc = peerConnectionRef.current
      const attemptId = callAttemptRef.current

      if (!pc || !data?.answer || !data?.targetSocketId) return

      callSocketIdRef.current = String(data.targetSocketId)

      try {
        await pc.setRemoteDescription(new RTCSessionDescription(data.answer))

        if (peerConnectionRef.current !== pc || callAttemptRef.current !== attemptId) {
          return
        }

        while (pendingRemoteIceRef.current.length > 0) {
          const candidate = pendingRemoteIceRef.current.shift()
          await pc.addIceCandidate(new RTCIceCandidate(candidate))

          if (peerConnectionRef.current !== pc || callAttemptRef.current !== attemptId) {
            return
          }
        }

        iceReadyRef.current = true
        flushPendingIce()
        setCallStatus('Call connected')
      } catch (error) {
        console.error('Apply call answer error:', error)
        if (peerConnectionRef.current === pc) {
          cleanupCall('Could not connect the call')
        }
      }
    }

    const handleIceCandidate = async ({ candidate } = {}) => {
      if (!candidate) return

      const pc = peerConnectionRef.current
      if (!pc) return

      if (!pc.remoteDescription) {
        pendingRemoteIceRef.current.push(candidate)
        return
      }

      try {
        await pc.addIceCandidate(new RTCIceCandidate(candidate))
      } catch (error) {
        console.error('Add ICE candidate error:', error)
      }
    }

    const handleCallRejected = () => cleanupCall('Call declined')
    const handleCallEnded = () => cleanupCall('Call ended')
    const handleCallError = (data) => {
      cleanupCall(data?.message || 'Call failed')
    }

    socket.on('incomingCall', handleIncomingCall)
    socket.on('callAccepted', handleCallAccepted)
    socket.on('iceCandidate', handleIceCandidate)
    socket.on('callRejected', handleCallRejected)
    socket.on('callEnded', handleCallEnded)
    socket.on('callError', handleCallError)

    return () => {
      socket.off('incomingCall', handleIncomingCall)
      socket.off('callAccepted', handleCallAccepted)
      socket.off('iceCandidate', handleIceCandidate)
      socket.off('callRejected', handleCallRejected)
      socket.off('callEnded', handleCallEnded)
      socket.off('callError', handleCallError)
      cleanupCall('')
    }
  }, [socket, flushPendingIce, cleanupCall])

  return {
    incomingCall,
    callType,
    callStatus,
    localStream,
    remoteStream,
    localVideoRef,
    remoteVideoRef,
    remoteAudioRef,
    startCall,
    acceptCall,
    rejectCall,
    endCall,
  }
}
