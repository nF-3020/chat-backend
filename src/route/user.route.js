const express = require('express')
const User = require('../models/user.model')
const route = express.Router()

// Create
route.post('/create', async (request, response) => {
    const { name, surname, age, email, password, phone, avatar, username, dateBirth, description } = request.body

    if (!name || !email || !password) {
        return response.status(400).json({
            message: "hamma o'zgaruvchilarni yuborish shart"
        })
    }

    const userExist = await User.findOne({ email }) // true

    if (!!userExist) {
        return response.status(400).json({
            message: "Bunday foydalanuvchi mavjud"
        })
    }

    const user = await User.create({
        name,
        surname,
        age,
        email,
        password,
        phone,
        avatar,
        username,
        dateBirth,
        description
    })

    response.status(201).json({
        message: "User muvofiqiyatli yaratildi",
        user
    })
    console.log("ISHLADI")
})
// Register
route.post('/register', async (req, res) => {
    try {
        const { name, surname, username, email, password } = req.body

        if (!name || !username || !email || !password) {
            return res.status(400).json({
                message: "Ism, username, email va parol majburiy"
            })
        }

        const normalizedEmail = email.trim().toLowerCase()
        const userExist = await User.findOne({
            $or: [{ email: normalizedEmail }, { username }]
        })

        if (userExist) {
            return res.status(400).json({
                message: "Bunday email yoki username band"
            })
        }

        const user = await User.create({
            name,
            surname,
            username,
            email: normalizedEmail,
            password
        })

        const { password: _, ...safeUser } = user.toObject()
        res.status(201).json({
            message: "Ro'yxatdan o'tdingiz",
            user: safeUser
        })
    } catch (e) {
        res.status(500).json({ message: "Serverda xatolik", error: e.message })
    }
})

// Login (email yoki username bilan)
route.post('/login', async (req, res) => {
    try {
        const { email, password } = req.body

        if (!email || !password) {
            return res.status(400).json({
                message: "Email (yoki username) va parolni kiriting"
            })
        }

        const identifier = email.trim()
        const user = await User.findOne({
            $or: [{ email: identifier.toLowerCase() }, { username: identifier }]
        })

        if (!user || user.password !== password) {
            return res.status(401).json({
                message: "Login yoki parol noto'g'ri"
            })
        }

        const { password: _, ...safeUser } = user.toObject()
        res.status(200).json({
            message: "Xush kelibsiz",
            user: safeUser
        })
    } catch (e) {
        res.status(500).json({ message: "Serverda xatolik", error: e.message })
    }
})

// Read
route.get('/getAll', async (req, res) => {
    // parolni hech qachon client'ga yubormaymiz
    const users = await User.find().select('-password')

    res.status(200).json({
        users
    })
})
// Update
// Delete


module.exports = route