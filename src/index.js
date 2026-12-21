// 
const connectDatabase = require('./config/database.js')
const express = require('express')
const cors = require('cors')
const userRoute = require('./route/user.route.js')
const http = require('http')
const { Server } = require('socket.io')
const mongoose = require('mongoose')
const Message = require('./models/messages.model.js')

// settings
const app = express()
const server = http.createServer(app)

app.use(cors({
    origin: ['http://localhost:5173', 'http://localhost:5174'],
}))

app.use(express.json())
const PORT = 5174


app.use('/users', userRoute)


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
    Message.find({ $or: [{ sender: senderId }, { recipient: senderId }] })
        .sort({ timestamp: 1 })
        .lean()
        .then((history) => user.emit('history', history))
        .catch((e) => console.log('history xatolik:', e.message))

    user.on('message', async (data) => {
        if (!data?.content?.trim() || !mongoose.isValidObjectId(data.recipient)) return

        try {
            // sender'ni server qo'yadi, client'dan ishonmaymiz
            const message = await Message.create({
                sender: senderId,
                recipient: data.recipient,
                content: data.content,
            })
            console.log('message:', message)

            io.emit('message', message)
        } catch (e) {
            console.log('message saqlashda xatolik:', e.message)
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