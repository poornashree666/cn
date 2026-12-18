const sequelize = require("./config/database");

async function testDatabase() {
    try {
        await sequelize.authenticate();

        console.log("================================");
        console.log("NET DOCTOR DATABASE CONNECTED!");
        console.log("MySQL connection successful!");
        console.log("================================");

    } catch (error) {
        console.error("Database connection failed:");
        console.error(error.message);
    } finally {
        await sequelize.close();
    }
}

testDatabase();