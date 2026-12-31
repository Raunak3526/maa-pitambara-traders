# MAA PITAMBARA TRADERS

### Grocery Store Management System

A web-based grocery store management application designed to simplify daily shop operations, inventory tracking, billing, customer management, and business analytics.

## Features

- **Dashboard:** Business overview, sales, expenses, profit, and outstanding payments.
- **Product Management:** Manage products and inventory.
- **Purchase Management:** Record and track purchases.
- **Sales Management:** Manage sales transactions and sales history.
- **Billing & Invoices:** Generate and manage customer invoices.
- **Customer Management:** Maintain customer records.
- **Payments & Udhaar:** Track payments and outstanding balances.
- **Expense Management:** Record and monitor business expenses.
- **Analytics & Reports:** View business performance and reports.
- **Admin Management:** Role-based administration.
- **Communication:** Customer communication and notifications.
- **Language Support:** English and Hindi interface.

## Tech Stack

**Frontend**
- React.js
- Vite
- Axios

**Backend**
- Node.js
- Express.js
- MongoDB
- Mongoose
- JWT Authentication
- Bcrypt

## Project Structure

```text
maa-shitala/
├── client/              # React frontend
│   └── src/
├── server/              # Express backend
│   ├── config/
│   ├── controllers/
│   ├── models/
│   ├── routes/
│   ├── middleware/
│   └── server.js
├── .gitignore
└── README.md
```

## Getting Started

### 1. Clone the Repository

```bash
git clone https://github.com/Raunak3526/maa-pitambara-traders.git
cd maa-pitambara-traders
```

### 2. Setup Backend

```bash
cd server
npm install
```

Create a `.env` file inside the `server` directory and configure the required environment variables.

```env
PORT=5000
NODE_ENV=development
CLIENT_URL=http://localhost:5173
MONGO_URI=your_mongodb_connection_string
JWT_SECRET=your_secure_jwt_secret
```

Add the remaining optional variables from `server/.env.example` if required by your configuration.

Start the backend:

```bash
npm start
```

### 3. Setup Frontend

Open another terminal:

```bash
cd client
npm install
```

Create a `.env` file inside the `client` directory:

```env
VITE_API_URL=http://localhost:5000/api
```

Start the frontend:

```bash
npm run dev
```

Open the local URL displayed by Vite, usually:

`http://localhost:5173`

## Deployment

- **Frontend:** Vercel
- **Backend:** Render
- **Database:** MongoDB Atlas

Configure production environment variables in the respective hosting dashboards. Never commit `.env` files or expose credentials in the repository.

## Security

- JWT-based authentication
- Password hashing using Bcrypt
- HTTP-only authentication cookies
- CORS configuration
- Authentication request rate limiting
- Environment-based secrets and configuration

## Author

**Raunak Mishra**

GitHub: [@Raunak3526](https://github.com/Raunak3526)

---

*MAA PITAMBARA TRADERS — Simplifying Grocery Store Management.*
