import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { User } from '../models/index.js';

// Generate JWT
const generateToken = (id) => {
  return jwt.sign({ id }, process.env.JWT_SECRET, {
    expiresIn: '30d',
  });
};

// @desc    Register new user
// @route   POST /api/auth/register
// @access  Public
export const registerUser = async (req, res) => {
  try {
    const { name, email, phone, password, companyName, gstNumber } = req.body;

    if (!name || !email || !phone || !password) {
      return res.status(400).json({ message: 'Please add all required fields' });
    }

    if (password.length < 6) {
      return res.status(400).json({ message: 'Password must be at least 6 characters' });
    }

    const cleanEmail = email.trim().toLowerCase();

    // Check email uniqueness
    const emailExists = await User.findOne({ where: { email: cleanEmail } });
    if (emailExists) {
      return res.status(400).json({ message: 'An account with this email already exists.' });
    }

    // Check phone uniqueness
    const phoneExists = await User.findOne({ where: { phone: phone.trim() } });
    if (phoneExists) {
      return res.status(400).json({ message: 'An account with this mobile number already exists.' });
    }

    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    const user = await User.create({
      name: name.trim(),
      phone: phone.trim(),
      email: cleanEmail,
      password: hashedPassword,
      companyName,
      gstNumber,
      isVerified: false
    });

    if (user) {
      res.status(201).json({
        id: user.id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: user.role,
        isVerified: user.isVerified,
        token: generateToken(user.id),
      });
    } else {
      res.status(400).json({ message: 'Invalid user data' });
    }
  } catch (error) {
    console.error('Register Error:', error);
    if (error.name === 'SequelizeUniqueConstraintError') {
      return res.status(400).json({ message: 'An account with these details already exists.' });
    }
    res.status(500).json({ message: 'Server error' });
  }
};

// @desc    Verify email OTP
// @route   POST /api/auth/verify
// @access  Private
export const verifyEmail = async (req, res) => {
  try {
    const { otp } = req.body;
    
    // DEV MODE: Hardcoded OTP 0000
    if (otp === '0000') {
      const user = await User.findByPk(req.user.id);
      if (user) {
        user.isVerified = true;
        await user.save();
        res.json({ message: 'Email verified successfully.', isVerified: true });
      } else {
        res.status(404).json({ message: 'User not found' });
      }
    } else {
      res.status(400).json({ message: 'Invalid verification code.' });
    }
  } catch (error) {
    console.error('Verify Error:', error);
    res.status(500).json({ message: 'Server error' });
  }
}

// @desc    Authenticate a user
// @route   POST /api/auth/login
// @access  Public
export const loginUser = async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ message: 'Please provide email and password' });
    }

    const cleanEmail = email.trim().toLowerCase();

    const user = await User.findOne({ where: { email: cleanEmail } });

    if (user && (await bcrypt.compare(password, user.password))) {
      res.json({
        id: user.id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: user.role,
        isVerified: user.isVerified,
        token: generateToken(user.id),
      });
    } else {
      // Security: Don't leak if email exists
      res.status(401).json({ message: 'Email or password is incorrect.' });
    }
  } catch (error) {
    console.error('Login Error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

// @desc    Forgot Password
// @route   POST /api/auth/forgot-password
// @access  Public
export const forgotPassword = async (req, res) => {
  try {
    const { email } = req.body;
    const cleanEmail = email.trim().toLowerCase();
    
    const user = await User.findOne({ where: { email: cleanEmail } });
    if (!user) {
      // Same message to not leak emails
      return res.status(200).json({ message: 'If the account exists, an OTP has been sent.' });
    }
    
    // Simulate sending OTP
    res.status(200).json({ message: 'If the account exists, an OTP has been sent.' });
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
};

// @desc    Reset Password
// @route   POST /api/auth/reset-password
// @access  Public
export const resetPassword = async (req, res) => {
  try {
    const { email, otp, newPassword } = req.body;
    const cleanEmail = email.trim().toLowerCase();

    if (otp !== '0000') {
      return res.status(400).json({ message: 'Invalid verification code.' });
    }

    const user = await User.findOne({ where: { email: cleanEmail } });
    if (!user) {
      return res.status(404).json({ message: "We couldn't verify this account. Please try again." });
    }

    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(newPassword, salt);
    
    user.password = hashedPassword;
    await user.save();

    res.status(200).json({ message: 'Password updated successfully.' });
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
}

// @desc    Get user data
// @route   GET /api/auth/me
// @access  Private
export const getMe = async (req, res) => {
  res.status(200).json(req.user);
};

// @desc    Update user profile
// @route   PUT /api/auth/profile
// @access  Private
export const updateProfile = async (req, res) => {
  try {
    const { name, companyName, gstNumber, email, address } = req.body;

    const user = await User.findByPk(req.user.id);

    if (user) {
      if (name) user.name = name.trim();
      if (companyName !== undefined) user.companyName = companyName;
      if (gstNumber !== undefined) user.gstNumber = gstNumber;
      if (address !== undefined) user.address = address;
      if (email !== undefined) {
        const cleanEmail = email.trim().toLowerCase();
        // Check if another user has this email
        const emailExists = await User.findOne({ where: { email: cleanEmail } });
        if (emailExists && emailExists.id !== user.id) {
          return res.status(400).json({ message: 'An account with this email already exists.' });
        }
        user.email = cleanEmail;
      }
      
      await user.save();

      res.json({
        id: user.id,
        name: user.name,
        phone: user.phone,
        email: user.email,
        companyName: user.companyName,
        gstNumber: user.gstNumber,
        address: user.address,
        role: user.role,
        isVerified: user.isVerified
      });
    } else {
      res.status(404).json({ message: 'User not found' });
    }
  } catch (error) {
    console.error('Update Profile Error:', error);
    if (error.name === 'SequelizeUniqueConstraintError') {
      return res.status(400).json({ message: 'An account with these details already exists.' });
    }
    res.status(500).json({ message: 'Server error' });
  }
};

// @desc    Change password (authenticated)
// @route   PUT /api/auth/change-password
// @access  Private
export const changePassword = async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;

    if (!currentPassword || !newPassword) {
      return res.status(400).json({ message: 'Please provide current and new password' });
    }

    if (newPassword.length < 6) {
      return res.status(400).json({ message: 'New password must be at least 6 characters' });
    }

    const user = await User.findByPk(req.user.id);
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    const isMatch = await bcrypt.compare(currentPassword, user.password);
    if (!isMatch) {
      return res.status(401).json({ message: 'Current password is incorrect' });
    }

    const salt = await bcrypt.genSalt(10);
    user.password = await bcrypt.hash(newPassword, salt);
    await user.save();

    res.json({ message: 'Password changed successfully' });
  } catch (error) {
    console.error('Change Password Error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};
