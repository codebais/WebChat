# WebChat 💬

**WebChat** is a real-time messaging application built using the MERN stack. It provides a platform where users can connect with people, exchange messages, share media, and communicate through individual and group conversations.

The application focuses on providing a smooth and interactive messaging experience with features such as real-time communication, read receipts, self-destructing messages, online presence, and browser push notifications.

## ✨ Features

### 🔐 1. Authentication & User Profile
- User registration and login.
- Email-based OTP verification during signup.
- Secure password handling.
- JWT-based authentication.
- Profile setup with profile picture, username, date of birth, and bio.
- View and manage profile information.

### 👥 2. Connections
- Discover and search for other users.
- Send connection requests.
- Accept or reject incoming requests.
- Manage personal connections.

### 💬 3. One-to-One Messaging
- Real-time messaging using Socket.IO.
- Instant message delivery.
- Online and offline user status.
- Live typing indicators.
- Message read receipts.
- Image and media sharing.

### 👨‍👩‍👧‍👦 4. Group Chats
- Create group conversations.
- Add and manage group members.
- Update group information and group pictures.
- Real-time group messaging.

### 🔥 5. Unique Features

**Whisper Mode**
- Send self-destructing messages.
- Messages automatically disappear 10 seconds after the recipient views them.

**Typing Heatmap**
- A dynamic typing indicator that responds to typing speed.
- Provides a visual representation of typing activity.

**Read Receipts**
- Track message delivery and read status.

**Browser Push Notifications**
- Receive notifications for incoming messages.
- Uses the Web Push API and service workers.

**Media Sharing**
- Share images and supported media files.
- Uses Wasabi cloud storage for media storage.

## 🛠️ Tech Stack

### Frontend
- React.js
- Vite
- JavaScript
- Tailwind CSS
- React Router
- Socket.IO Client

### Backend
- Node.js
- Express.js
- MongoDB
- Mongoose
- Socket.IO
- JWT Authentication
- Nodemailer
- Multer
- Web Push

### Tools & Services
- Git & GitHub
- Visual Studio Code
- Postman
- MongoDB Atlas
- Wasabi Cloud Storage

## 📁 Project Structure

```text
webChatApplication/
│
├── backend/
│   ├── config/
│   ├── middleware/
│   ├── models/
│   ├── routes/
│   ├── utils/
│   ├── uploads/
│   ├── server.js
│   └── package.json
│
├── frontend/
│   ├── public/
│   │   ├── sw.js
│   │   ├── manifest.webmanifest
│   │   ├── icon-192.png
│   │   └── icon-512.png
│   │
│   ├── src/
│   │   ├── components/
│   │   ├── hooks/
│   │   ├── pages/
│   │   ├── utils/
│   │   └── socket.js
│   │
│   └── package.json
│
└── README.md
```

## ⚙️ Installation & Setup

### Prerequisites
- Node.js
- npm
- MongoDB Atlas account or local MongoDB
- Git

### 1. Clone the Repository

```bash
git clone https://github.com/duttdiya/WebChat.git
cd WebChat
```

### 2. Backend Setup

Navigate to the backend directory:

```bash
cd backend
npm install
```

Create a `.env` file inside the `backend` folder and configure the following variables:

```env
PORT=
MONGO_URI=
EMAIL_USER=
EMAIL_PASS=
OTP_SECRET=
JWT_SECRET=

WASABI_ACCESS_KEY=
WASABI_SECRET_KEY=
WASABI_BUCKET=
WASABI_REGION=
WASABI_ENDPOINT=

VAPID_SUBJECT=mailto:your-email@example.com
VAPID_PUBLIC_KEY=
VAPID_PRIVATE_KEY=
```

### Environment Variables

| Variable | Description |
|---|---|
| `PORT` | Port on which the backend server runs |
| `MONGO_URI` | MongoDB connection string |
| `EMAIL_USER` | Email address used for OTP delivery |
| `EMAIL_PASS` | Email app password |
| `OTP_SECRET` | Secret used for OTP-related operations |
| `JWT_SECRET` | Secret used for JWT authentication |
| `WASABI_ACCESS_KEY` | Wasabi storage access key |
| `WASABI_SECRET_KEY` | Wasabi storage secret key |
| `WASABI_BUCKET` | Wasabi bucket name |
| `WASABI_REGION` | Wasabi storage region |
| `WASABI_ENDPOINT` | Wasabi storage endpoint |
| `VAPID_SUBJECT` | Contact information for Web Push |
| `VAPID_PUBLIC_KEY` | Public VAPID key |
| `VAPID_PRIVATE_KEY` | Private VAPID key |

Start the backend server:

```bash
npm start
```

### 3. Frontend Setup

Open another terminal and navigate to the frontend directory:

```bash
cd frontend
npm install
```

Create a `.env` file inside the `frontend` folder:

```env
VITE_API_URL=http://localhost:5000
```

Start the frontend development server:

```bash
npm run dev
```

### 4. Run the Application

Open your browser and visit:

```text
http://localhost:5173
```

The frontend runs on port `5173`, while the backend runs on port `5000` by default.

## 🔄 Application Workflow

1. A new user registers using their name, phone number, email, and password.
2. An OTP is sent to the registered email address.
3. After successful OTP verification, the user completes their profile.
4. Users can discover other people and send connection requests.
5. Once connected, users can start individual conversations.
6. Users can also create and participate in group chats.
7. Messages, typing indicators, and online activity are updated in real time using Socket.IO.
8. Users can receive browser notifications for incoming messages.

## 🔒 Security

- JWT-based authentication.
- Protected backend routes.
- Password hashing.
- Email OTP verification.
- Environment variables for sensitive configuration.
- Validation of uploaded media files.
- Secure handling of push notification subscriptions.

## 🚀 Future Improvements

- Improve push notification reliability across browsers and devices.
- Add message reactions and reply functionality.
- Add message search and conversation filtering.
- Improve mobile responsiveness.
- Introduce additional privacy and notification controls.

