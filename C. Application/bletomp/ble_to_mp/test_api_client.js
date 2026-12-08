/**
 * TEST CLIENT: API V1 QUERY
 * This script demonstrates how another machine can ask your server
 * for specific officer data via the new V1 Query API.
 */

const axios = require('axios'); // Note: You would need to run 'npm install axios' on the other machine

// 1. Configuration (Change the URL to your ngrok link)
const API_URL = "https://plumular-unwrathful-kristan.ngrok-free.dev/api/v1/query";
const TOKEN = "POLICE_SECRET_789";

async function performQuery(params) {
    try {
        console.log(`[TEST] Asking for:`, params);

        const response = await axios.post(API_URL, params, {
            headers: {
                'x-access-token': TOKEN,
                'Content-Type': 'application/json'
            }
        });

        console.log(`[SUCCESS] Found ${response.data.count} results.`);
        console.log(JSON.stringify(response.data.data, null, 2));

    } catch (error) {
        console.error(`[ERROR]`, error.response ? error.response.data : error.message);
    }
}

// --- TEST SCENARIOS ---

// Scenario A: Ask for a specific officer by ID
// performQuery({ officer_id: "HRPN-101" });

// Scenario B: Ask for everyone's data on a specific date
performQuery({ date: "2026-03-19", limit: 5 });

// Scenario C: Search by name
// performQuery({ name: "Devam" });