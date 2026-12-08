const axios = require("axios");
const crypto = require("crypto");

const MOMO_BASE_URL =
    process.env.MOMO_BASE_URL || "https://sandbox.momodeveloper.mtn.com";

async function getAccessToken() {
    const credentials = Buffer.from(
        `${process.env.MOMO_API_USER}:${process.env.MOMO_API_KEY}`
    ).toString("base64");

    const response = await axios.post(
        `${MOMO_BASE_URL}/collection/token/`,
        null,
        {
            headers: {
                Authorization: `Basic ${credentials}`,
                "Ocp-Apim-Subscription-Key":
                    process.env.MOMO_SUBSCRIPTION_KEY,
                "Content-Type": "application/x-www-form-urlencoded"
            }
        }
    );

    return response.data.access_token;
}

async function requestToPay({
    amount,
    currency = "RWF",
    externalId,
    payerPhone,
    payerMessage = "Rwhatsapp Market Payment",
    payeeNote = "Rwhatsapp Market Payment",
    referenceId: suppliedReferenceId
}) {
    const accessToken = await getAccessToken();

    const referenceId = suppliedReferenceId || crypto.randomUUID();

    let response;

    try {
        response = await axios.post(
            `${MOMO_BASE_URL}/collection/v1_0/requesttopay`,
            {
                amount: String(amount),
                currency: process.env.MOMO_ENV === "sandbox" ? "EUR" : currency,
                externalId: String(externalId),
                payer: {
                    partyIdType: "MSISDN",
                    partyId: String(payerPhone)
                },
                payerMessage,
                payeeNote
            },
            {
                headers: {
                    Authorization: `Bearer ${accessToken}`,
                    "X-Reference-Id": referenceId,
                    "X-Target-Environment": "sandbox",
                    "Ocp-Apim-Subscription-Key":
                        process.env.MOMO_SUBSCRIPTION_KEY,
                    "Content-Type": "application/json"
                }
            }
        );
    } catch (error) {
        error.momoRequestAttempted = true;
        throw error;
    }

    return {
        referenceId,
        status: response.status
    };
}

module.exports = {
    getAccessToken,
    requestToPay
};
