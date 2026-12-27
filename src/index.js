// Ba'zi tarmoqlarda mongodb+srv manzili topilmaydi, shuning uchun DNS'ni o'zimiz beramiz
require('node:dns').setServers(['8.8.8.8', '1.1.1.1'])
const connectDatabase = require('./config/database.js')
const express = require('express')
const cors = require('cors')
const userRoute = require('./route/user.route.js')
const adminRoute = require('./route/admin.route.js')
const http = require('http')
const { Server } = require('socket.io')
const mongoose = require('mongoose')
const Message = require('./models/messages.model.js')
const User = require('./models/user.model.js')

// settings
const app = express()
const server = http.createServer(app)

app.use(cors({
    origin: ['http://localhost:5173', 'http://localhost:5174'],
}))

app.use(express.json())
const PORT = 5000


app.use('/users', userRoute)
app.use('/admin', adminRoute)


const io = new Server(server, {
    cors: {
        origin: "*",
        methods: ["GET", "POST"]
    }
})

io.on('connection', (user) => {
    console.log('User connected:', user.id)

    // client socket.auth = { userId } orqali ulanadi
    const senderId = user.handshake.auth?.userId

    if (!mongoose.isValidObjectId(senderId)) {
        console.log('userId noto\'g\'ri, uzildi:', senderId)
        user.disconnect()
        return
    }

    // ulanganda shu userga tegishli barcha eski xabarlarni yuboramiz
    // (o'chirilgan xabarlar yuborilmaydi)
    Message.find({ $or: [{ sender: senderId }, { recipient: senderId }], deletedAt: null })
        .sort({ timestamp: 1 })
        .lean()
        .then((history) => user.emit('history', history))
        .catch((e) => console.log('history xatolik:', e.message))

    // callback orqali client xabar saqlangan-saqlanmaganini biladi
    user.on('message', async (data, callback) => {
        if (!data?.content?.trim() || !mongoose.isValidObjectId(data.recipient)) {
            callback?.({ ok: false })
            return
        }

        try {
            // sender'ni server qo'yadi, client'dan ishonmaymiz
            const message = await Message.create({
                sender: senderId,
                recipient: data.recipient,
                content: data.content,
            })
            console.log('message:', message)

            io.emit('message', message)
            callback?.({ ok: true })
        } catch (e) {
            console.log('message saqlashda xatolik:', e.message)
            callback?.({ ok: false })
        }
    })

    // Xabarni o'chirish: o'z xabarini yoki admin bo'lsa istalganini.
    // Bazadan butunlay o'chirmaymiz — deletedAt qo'yamiz (statistika uchun).
    user.on('delete-message', async (data) => {
        const messageId = data?.messageId
        if (!mongoose.isValidObjectId(messageId)) return

        try {
            const [message, me] = await Promise.all([
                Message.findById(messageId),
                User.findById(senderId).select('role')
            ])
            if (!message || message.deletedAt) return

            const isAdmin = ['admin', 'owner'].includes(me?.role)
            if (String(message.sender) !== senderId && !isAdmin) return

            message.deletedAt = new Date()
            message.deletedBy = senderId
            await message.save()

            io.emit('message-deleted', { _id: String(message._id) })
        } catch (e) {
            console.log('xabarni o\'chirishda xatolik:', e.message)
        }
    })

    user.on('disconnect', () => {
        console.log('User disconnected:', user.id)
    })
})


server.listen(PORT, () => {
    console.log(`Server http://localhost:${PORT} PORTDA da ishga tushdi `)
})

connectDatabase()