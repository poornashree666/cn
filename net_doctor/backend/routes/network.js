const express = require("express");
const dns = require("dns").promises;
const https = require("https");
const os = require("os");
const { execFile } = require("child_process");

const router = express.Router();

// Check internet connection
function checkInternet() {
    return new Promise((resolve) => {
        const request = https.get("https://example.com", (response) => {
            response.resume();
            resolve(true);
        });

        request.setTimeout(5000, () => {
            request.destroy();
            resolve(false);
        });

        request.on("error", () => resolve(false));
    });
}

// Network diagnosis
router.get("/diagnose", async (req, res) => {
    let dnsStatus = false;

    try {
        await dns.lookup("example.com");
        dnsStatus = true;
    } catch (error) {
        dnsStatus = false;
    }

    const internetStatus = await checkInternet();

    let diagnosis;

    if (!dnsStatus) {
        diagnosis = "DNS resolution failed. Check your DNS settings.";
    } else if (!internetStatus) {
        diagnosis = "Internet connection unavailable or unreachable.";
    } else {
        diagnosis = "Network connection is working normally.";
    }

    res.json({
        project: "NET DOCTOR",
        dns: dnsStatus ? "Working" : "Failed",
        internet: internetStatus ? "Connected" : "Not Connected",
        diagnosis
    });
});

// Existing network monitoring
async function getNetworkMetrics() {
    let dnsLatency = null;
    let internetLatency = null;
    let dnsStatus = false;
    let internetStatus = false;

    try {
        const start = Date.now();
        await dns.lookup("example.com");
        dnsLatency = Date.now() - start;
        dnsStatus = true;
    } catch (error) {
        dnsStatus = false;
    }

    try {
        const start = Date.now();

        await new Promise((resolve, reject) => {
            const request = https.get("https://example.com", (response) => {
                response.resume();
                internetLatency = Date.now() - start;
                internetStatus =
                    response.statusCode >= 200 &&
                    response.statusCode < 400;
                resolve();
            });

            request.setTimeout(5000, () => {
                request.destroy(new Error("Request timeout"));
            });

            request.on("error", reject);
        });
    } catch (error) {
        internetStatus = false;
    }

    let health = "Excellent";

    if (!dnsStatus || !internetStatus) {
        health = "Critical";
    } else if (internetLatency > 1000) {
        health = "Poor";
    } else if (internetLatency > 500) {
        health = "Fair";
    }

    return {
        dns: dnsStatus ? "Working" : "Failed",
        internet: internetStatus ? "Connected" : "Disconnected",
        dnsLatency,
        internetLatency,
        health,
        timestamp: new Date().toISOString()
    };
}

// Live monitoring API
router.get("/monitor", async (req, res) => {
    try {
        const metrics = await getNetworkMetrics();

        res.json({
            project: "NET DOCTOR",
            success: true,
            metrics
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: "Network monitoring failed",
            error: error.message
        });
    }
});

// Convert IPv4 address into a number
function ipToNumber(ip) {
    return ip.split(".").reduce(
        (result, part) => ((result * 256) + Number(part)) >>> 0,
        0
    );
}

// Convert number into IPv4 address
function numberToIp(number) {
    return [
        (number >>> 24) & 255,
        (number >>> 16) & 255,
        (number >>> 8) & 255,
        number & 255
    ].join(".");
}

// Find the laptop's local Wi-Fi network
function getLocalNetwork() {
    const interfaces = os.networkInterfaces();
    const available = [];

    for (const [name, addresses] of Object.entries(interfaces)) {
        for (const address of addresses || []) {
            if (
                address.family === "IPv4" &&
                !address.internal &&
                !address.address.startsWith("169.254.")
            ) {
                available.push({
                    name,
                    ip: address.address,
                    netmask: address.netmask
                });
            }
        }
    }

    // Prefer Wi-Fi over other network interfaces
    available.sort((a, b) => {
        const aWifi = /wi-?fi|wlan|wireless/i.test(a.name);
        const bWifi = /wi-?fi|wlan|wireless/i.test(b.name);

        return Number(bWifi) - Number(aWifi);
    });

    if (available.length === 0) {
        throw new Error("No active local network connection found.");
    }

    const network = available[0];

    const ipNumber = ipToNumber(network.ip);
    const maskNumber = ipToNumber(network.netmask);

    const networkNumber = (ipNumber & maskNumber) >>> 0;
    const broadcastNumber =
        (networkNumber | (~maskNumber >>> 0)) >>> 0;

    const totalHosts = broadcastNumber - networkNumber - 1;

    if (totalHosts < 1 || totalHosts > 512) {
        throw new Error(
            "Network size is unsupported for automatic scanning."
        );
    }

    return {
        ...network,
        networkNumber,
        broadcastNumber,
        totalHosts
    };
}

// Ping one local device
function pingDevice(ip) {
    return new Promise((resolve) => {
        const windows = process.platform === "win32";

        const args = windows
            ? ["-n", "1", "-w", "500", ip]
            : ["-c", "1", "-W", "1", ip];

        execFile(
            "ping",
            args,
            { timeout: 1500, windowsHide: true },
            (error) => {
                resolve(!error);
            }
        );
    });
}

// Read the local ARP table
function getArpTable() {
    return new Promise((resolve) => {
        execFile(
            "arp",
            ["-a"],
            { timeout: 3000, windowsHide: true },
            (error, stdout) => {
                if (error) {
                    resolve([]);
                    return;
                }

                const devices = [];

                for (const line of stdout.split(/\r?\n/)) {
                    const ipMatch = line.match(
                        /\b(?:\d{1,3}\.){3}\d{1,3}\b/
                    );

                    const macMatch = line.match(
                        /\b(?:[0-9a-f]{2}[:-]){5}[0-9a-f]{2}\b/i
                    );

                    if (ipMatch) {
                        devices.push({
                            ip: ipMatch[0],
                            mac: macMatch ? macMatch[0] : null
                        });
                    }
                }

                resolve(devices);
            }
        );
    });
}
// Identify a device using reverse DNS and Windows NetBIOS

async function getDeviceName(ip) {
    // Method 1: Reverse DNS hostname lookup
    try {
        const hostnames = await dns.reverse(ip);

        if (hostnames && hostnames.length > 0) {
            return hostnames[0].replace(/\.$/, "");
        }
    } catch (error) {
        // Continue to the next method
    }

    // Method 2: Windows NetBIOS name lookup
    if (process.platform === "win32") {
        try {
            const hostname = await new Promise((resolve) => {
                execFile(
                    "nbtstat",
                    ["-A", ip],
                    { timeout: 3000, windowsHide: true },
                    (error, stdout) => {
                        if (error || !stdout) {
                            resolve(null);
                            return;
                        }

                        const match = stdout.match(
                            /^\s*([^\s<]+)\s+<00>\s+UNIQUE/im
                        );

                        resolve(match ? match[1] : null);
                    }
                );
            });

            if (hostname) {
                return hostname;
            }
        } catch (error) {
            // Continue to fallback
        }
    }

    return "Unknown Device";
}
// Get connected device name

// Get the actual device hostname


// Scan local network for connected devices
router.get("/devices", async (req, res) => {
    try {
        const network = getLocalNetwork();

        const reachableDevices = new Set();

        // Scan devices in batches to avoid excessive processes
        const ips = [];

        for (
            let current = network.networkNumber + 1;
            current < network.broadcastNumber;
            current++
        ) {
            const ip = numberToIp(current);

            if (ip !== network.ip) {
                ips.push(ip);
            }
        }

        for (let i = 0; i < ips.length; i += 32) {
            const batch = ips.slice(i, i + 32);

            const results = await Promise.all(
                batch.map(async (ip) => ({
                    ip,
                    reachable: await pingDevice(ip)
                }))
            );

            results.forEach((device) => {
                if (device.reachable) {
                    reachableDevices.add(device.ip);
                }
            });
        }

        const arpDevices = await getArpTable();

        const deviceMap = new Map();

        arpDevices.forEach((device) => {
            const number = ipToNumber(device.ip);

            if (
                number > network.networkNumber &&
                number < network.broadcastNumber &&
                device.ip !== network.ip
            ) {
                deviceMap.set(device.ip, {
                    ip: device.ip,
                    mac: device.mac,
                    status: reachableDevices.has(device.ip)
                        ? "Reachable"
                        : "Seen in ARP cache"
                });
            }
        });

        reachableDevices.forEach((ip) => {
            if (!deviceMap.has(ip)) {
                deviceMap.set(ip, {
                    ip,
                    mac: null,
                    status: "Reachable"
                });
            }
        });

        const devices = await Promise.all(
        Array.from(deviceMap.values()).map(async (device) => {
        const deviceName = await getDeviceName(device.ip);

        return {
    ...device,
    hostname: deviceName
};
    })
);

        res.json({
            success: true,
            network: network.name,
            localIp: network.ip,
            subnetMask: network.netmask,
            totalDetected: devices.length,
            devices,
            note: "Only reachable or recently recorded local network devices can be detected. This is not a guaranteed hotspot client count.",
            lastScanned: new Date().toISOString()
        });

    } catch (error) {
        res.status(500).json({
            success: false,
            message: "Device scanning failed",
            error: error.message
        });
    }
});

module.exports = router;