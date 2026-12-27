require('node:dns').setServers(['8.8.8.8', '1.1.1.1'])
const connectDatabase = require('./config/database.js')
const express = require('express')
const cors = require('cors')
const userRoute = require('./route/user.route.js')
const messageRoute = require('./route/message.route.js')
const Message = require('./models/messages.model.js')
const http = require('http')
const { Server } = require('socket.io')

// settings
const app = express()
const server = http.createServer(app)

app.use(cors({
    origin: ['http://localhost:5173', 'http://localhost:5174'],
}))

app.use(express.json())
const PORT = 5000


app.use('/users', userRoute)
app.use('/messages', messageRoute)


const io = new Server(server, {
    cors: {
        origin: "*",
        methods: ["GET", "POST"]
    }
})

io.on('connection', (user) => {
    console.log('User connected:', user.id)

    user.on('message', async (data, callback) => {
        try {
            const { sender, recipient, content } = data

            if (!sender || !recipient || !content) {
                throw new Error("sender, recipient va content majburiy")
            }

            // Avval bazaga saqlaymiz, keyin hammaga yuboramiz
            const message = await Message.create({ sender, recipient, content })

            io.emit('message', {
                _id: message._id.toString(),
                sender,
                recipient,
                content: message.content,
                timestamp: message.timestamp
            })
            callback?.({ ok: true })
        } catch (e) {
            console.log('Xabar saqlanmadi:', e.message)
            callback?.({ ok: false })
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