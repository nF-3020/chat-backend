const express = require('express')
const mongoose = require('mongoose')
const User = require('../models/user.model')
const Message = require('../models/messages.model')
const route = express.Router()

// Rollar:
//   owner — bosh admin: hamma narsa, adminlarni tayinlaydi
//   admin — oddiy admin: statistika, oddiy userlarni o'chiradi
//   user  — oddiy foydalanuvchi
const ADMIN_ROLES = ['admin', 'owner']

// DIQQAT: token yo'q — admin'ni 'x-user-id' header orqali tekshiramiz.
// Bu faqat local ishlab chiqish uchun, haqiqiy himoya emas.
const requireAdmin = async (req, res, next) => {
    const userId = req.get('x-user-id')

    if (!mongoose.isValidObjectId(userId)) {
        return res.status(401).json({ message: "Avval tizimga kiring" })
    }

    const admin = await User.findById(userId).select('role')
    if (!ADMIN_ROLES.includes(admin?.role)) {
        return res.status(403).json({ message: "Bu sahifa faqat adminlar uchun" })
    }

    req.adminId = String(admin._id)
    req.adminRole = admin.role
    next()
}

route.use(requireAdmin)

// Statistika
route.get('/stats', async (req, res) => {
    const startOfDay = new Date()
    startOfDay.setHours(0, 0, 0, 0)

    const [users, owners, admins, messagesAll, messagesDeleted, messagesToday] = await Promise.all([
        User.countDocuments(),
        User.countDocuments({ role: 'owner' }),
        User.countDocuments({ role: 'admin' }),
        Message.countDocuments(),
        Message.countDocuments({ deletedAt: { $ne: null } }),
        Message.countDocuments({ timestamp: { $gte: startOfDay } })
    ])

    res.status(200).json({
        users: { total: users, owners, admins },
        messages: {
            total: messagesAll,
            active: messagesAll - messagesDeleted,
            deleted: messagesDeleted,
            today: messagesToday
        }
    })
})

// Barcha foydalanuvchilar + har birining xabarlari soni
route.get('/users', async (req, res) => {
    const [users, counts] = await Promise.all([
        User.find().select('-password').lean(),
        Message.aggregate([{ $group: { _id: '$sender', count: { $sum: 1 } } }])
    ])

    const countBySender = new Map(counts.map((c) => [String(c._id), c.count]))

    res.status(200).json({
        users: users.map((u) => ({
            ...u,
            role: u.role || 'user',
            messageCount: countBySender.get(String(u._id)) || 0
        }))
    })
})

// Rolni o'zgartirish (user <-> admin) — faqat bosh admin
route.patch('/users/:id/role', async (req, res) => {
    const { id } = req.params
    const { role } = req.body

    if (req.adminRole !== 'owner') {
        return res.status(403).json({ message: "Adminlarni faqat bosh admin tayinlaydi" })
    }
    // owner rolini API orqali berib/olib bo'lmaydi
    if (!mongoose.isValidObjectId(id) || !['user', 'admin'].includes(role)) {
        return res.status(400).json({ message: "Noto'g'ri so'rov" })
    }

    const target = await User.findById(id).select('role')
    if (!target) {
        return res.status(404).json({ message: "Foydalanuvchi topilmadi" })
    }
    if (target.role === 'owner') {
        return res.status(400).json({ message: "Bosh adminning rolini o'zgartirib bo'lmaydi" })
    }

    target.role = role
    await target.save()

    res.status(200).json({ user: { _id: String(target._id), role: target.role } })
})

// Foydalanuvchini o'chirish:
//   admin — faqat oddiy userlarni, owner — userlar va adminlarni
route.delete('/users/:id', async (req, res) => {
    const { id } = req.params

    if (!mongoose.isValidObjectId(id)) {
        return res.status(400).json({ message: "Noto'g'ri id" })
    }
    if (id === req.adminId) {
        return res.status(400).json({ message: "O'zingizni o'chira olmaysiz" })
    }

    const target = await User.findById(id).select('role')
    if (!target) {
        return res.status(404).json({ message: "Foydalanuvchi topilmadi" })
    }

    const targetRole = target.role || 'user'
    const allowed =
        targetRole === 'user' || (targetRole === 'admin' && req.adminRole === 'owner')
    if (!allowed) {
        return res.status(403).json({ message: "Bu foydalanuvchini o'chirishga huquqingiz yo'q" })
    }

    await target.deleteOne()
    res.status(200).json({ message: "Foydalanuvchi o'chirildi" })
})


module.exports = route
