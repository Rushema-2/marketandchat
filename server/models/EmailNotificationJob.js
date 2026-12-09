const mongoose = require("mongoose");

const emailNotificationJobSchema = new mongoose.Schema({
    recipient: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true,
        index: true
    },
    category: {
        type: String,
        enum: ["marketplace", "nexusTV", "services"],
        required: true
    },
    contentId: {
        type: mongoose.Schema.Types.ObjectId,
        required: true
    },
    contentTitle: {
        type: String,
        required: true,
        trim: true,
        maxlength: 200
    },
    itemUrl: {
        type: String,
        required: true
    },
    idempotencyKey: {
        type: String,
        required: true,
        unique: true
    },
    status: {
        type: String,
        enum: ["pending", "processing", "sent", "failed", "cancelled"],
        default: "pending",
        index: true
    },
    attempts: {
        type: Number,
        default: 0
    },
    nextAttemptAt: {
        type: Date,
        default: Date.now,
        index: true
    },
    lockedAt: {
        type: Date,
        default: null
    },
    sentAt: {
        type: Date,
        default: null
    },
    lastError: {
        type: String,
        default: ""
    }
}, {
    timestamps: true
});

emailNotificationJobSchema.index({
    status: 1,
    nextAttemptAt: 1,
    createdAt: 1
});

module.exports = mongoose.model(
    "EmailNotificationJob",
    emailNotificationJobSchema
);
