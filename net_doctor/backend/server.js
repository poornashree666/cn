const express = require("express");
const cors = require("cors");
require("dotenv").config();

const sequelize = require("./config/database");
const networkRoutes = require("./routes/network");

const app = express();

app.use(cors());
app.use(express.json());
app.use("/api", networkRoutes);

// Home route
app.get("/", (req, res) => {
    res.json({
        message: "Welcome to NET DOCTOR",
        project: "Automatic Network Failure Diagnosis",
        status: "Backend is running"
    });
});

// Database health check
app.get("/api/health", (req, res) => {
    res.json({
        status: "OK",
        message: "NET DOCTOR API is working"
    });
});

const PORT = process.env.PORT || 5000;

async function startServer() {
    try {
        await sequelize.authenticate();

        console.log("MySQL Database Connected Successfully!");

        app.listen(PORT, () => {
            console.log(`NET DOCTOR Server running on http://localhost:${PORT}`);
        });

    } catch (error) {
        console.error("Database connection failed:", error.message);
    }
}

startServer();