const express = require('express')
const Message = require('../models/messages.model')
const route = express.Router()

// Ikki foydalanuvchi orasidagi xabarlar (eskidan yangiga)
route.get('/:me/:friend', async (req, res) => {
    try {
        const { me, friend } = req.params

        const messages = await Message.find({
            $or: [
                { sender: me, recipient: friend },
                { sender: friend, recipient: me }
            ]
        }).sort({ timestamp: 1 })

        res.status(200).json({ messages })
    } catch (e) {
        res.status(500).json({ message: "Serverda xatolik", error: e.message })
    }
})

module.exports = route
