const User = require("../models/User");
const EmailNotificationJob = require("../models/EmailNotificationJob");
const transporter = require("../config/mailer");

const MAX_ATTEMPTS = 8;
const BATCH_SIZE = 10;
const STALE_LOCK_MS = 10 * 60 * 1000;

const categories = {
    marketplace: "Marketplace",
    nexusTV: "Nexus TV",
    services: "Services"
};

let workerRunning = false;

const escapeHtml = (value = "") => String(value).replace(
    /[&<>"']/g,
    (character) => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    })[character]
);

const getFrontendUrl = () => (
    process.env.CLIENT_URL ||
    process.env.FRONTEND_URL ||
    "https://marketandchat.vercel.app"
).replace(/\/+$/, "");

const enqueueContentNotification = async ({
    category,
    contentId,
    contentTitle,
    publisherId,
    itemUrl
}) => {
    if (!categories[category] || !contentId || !contentTitle || !itemUrl) {
        throw new Error("Invalid email notification data");
    }

    const preferencePath = `emailNotifications.${category}`;

    const recipients = await User.find({
        _id: { $ne: publisherId },
        email: { $exists: true, $ne: "" },
        [preferencePath]: true
    }).select("_id").lean();

    if (!recipients.length) return 0;

    const operations = recipients.map((recipient) => ({
        updateOne: {
            filter: {
                idempotencyKey: `${category}:${contentId}:${recipient._id}`
            },
            update: {
                $setOnInsert: {
                    recipient: recipient._id,
                    category,
                    contentId,
                    contentTitle: String(contentTitle).slice(0, 200),
                    itemUrl,
                    idempotencyKey: `${category}:${contentId}:${recipient._id}`,
                    status: "pending",
                    attempts: 0,
                    nextAttemptAt: new Date()
                }
            },
            upsert: true
        }
    }));

    await EmailNotificationJob.bulkWrite(operations, { ordered: false });
    return recipients.length;
};

const claimNextJob = async () => {
    const now = new Date();
    const staleBefore = new Date(now.getTime() - STALE_LOCK_MS);

    return EmailNotificationJob.findOneAndUpdate(
        {
            attempts: { $lt: MAX_ATTEMPTS },
            $or: [
                {
                    status: "pending",
                    nextAttemptAt: { $lte: now }
                },
                {
                    status: "processing",
                    lockedAt: { $lte: staleBefore }
                }
            ]
        },
        {
            $set: {
                status: "processing",
                lockedAt: now
            },
            $inc: { attempts: 1 }
        },
        {
            new: true,
            sort: { createdAt: 1 }
        }
    );
};

const processOneJob = async (job) => {
    const user = await User.findById(job.recipient)
        .select("email firstName emailNotifications");

    if (
        !user ||
        !user.email ||
        user.emailNotifications?.[job.category] !== true
    ) {
        await EmailNotificationJob.updateOne(
            { _id: job._id, status: "processing" },
            {
                $set: {
                    status: "cancelled",
                    lockedAt: null,
                    lastError: "Recipient unavailable or notification preference disabled."
                }
            }
        );
        return;
    }

    const link = `${getFrontendUrl()}${job.itemUrl}`;
    const categoryLabel = categories[job.category];
    const safeTitle = escapeHtml(job.contentTitle);
    const safeName = escapeHtml(user.firstName || "there");
    const safeLink = escapeHtml(link);

    try {
        await transporter.sendMail({
            from: process.env.MAIL_FROM || process.env.MAIL_USER,
            to: user.email,
            subject: `New ${categoryLabel} update: ${job.contentTitle}`,
            text:
                `Hello ${user.firstName || "there"},\n\n` +
                `A new item has been published in ${categoryLabel}:\n` +
                `${job.contentTitle}\n\n` +
                `View it here: ${link}\n\n` +
                `You can manage these email preferences from your NR Nexus profile.`,
            html: `
                <div style="font-family:Arial,sans-serif;max-width:600px;margin:auto;color:#20352a">
                    <h2 style="color:#0b6b35">NR Nexus</h2>
                    <p>Hello ${safeName},</p>
                    <p>A new item has been published in <strong>${escapeHtml(categoryLabel)}</strong>.</p>
                    <h3>${safeTitle}</h3>
                    <p>
                        <a href="${safeLink}" style="display:inline-block;padding:12px 20px;background:#087e3b;color:#fff;text-decoration:none;border-radius:7px">
                            View this item
                        </a>
                    </p>
                    <p style="font-size:12px;color:#68776d">
                        You received this email because you enabled ${escapeHtml(categoryLabel)} email notifications in NR Nexus.
                    </p>
                    <p style="font-size:12px;color:#68776d">
                        Manage your preferences in your NR Nexus profile.
                    </p>
                </div>
            `
        });

        await EmailNotificationJob.updateOne(
            { _id: job._id, status: "processing" },
            {
                $set: {
                    status: "sent",
                    sentAt: new Date(),
                    lockedAt: null,
                    lastError: ""
                }
            }
        );
    } catch (error) {
        const exhausted = job.attempts >= MAX_ATTEMPTS;
        const delayMs = Math.min(
            60 * 1000 * (2 ** Math.max(0, job.attempts - 1)),
            60 * 60 * 1000
        );

        await EmailNotificationJob.updateOne(
            { _id: job._id, status: "processing" },
            {
                $set: {
                    status: exhausted ? "failed" : "pending",
                    nextAttemptAt: new Date(Date.now() + delayMs),
                    lockedAt: null,
                    lastError: String(error.message || "Email delivery failed").slice(0, 500)
                }
            }
        );

        console.error(
            `Email notification delivery failed for job ${job._id}:`,
            error.message
        );
    }
};

const processEmailNotificationQueue = async () => {
    if (workerRunning) return;
    workerRunning = true;

    try {
        for (let index = 0; index < BATCH_SIZE; index += 1) {
            const job = await claimNextJob();
            if (!job) break;
            await processOneJob(job);
        }
    } catch (error) {
        console.error("Email notification queue error:", error.message);
    } finally {
        workerRunning = false;
    }
};

const startEmailNotificationWorker = () => {
    processEmailNotificationQueue();

    const interval = setInterval(
        processEmailNotificationQueue,
        10 * 1000
    );

    if (typeof interval.unref === "function") interval.unref();

    console.log("Email notification worker started.");
};

module.exports = {
    enqueueContentNotification,
    processEmailNotificationQueue,
    startEmailNotificationWorker
};
