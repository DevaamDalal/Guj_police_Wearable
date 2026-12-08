// LOGIN PAGE LOGIC
const loginForm = document.getElementById('loginForm');
if (loginForm) {
    loginForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const serverUrl = document.getElementById('serverUrl').value;
        if (serverUrl) {
            let cleanUrl = serverUrl.trim().replace(/\/$/, "");

            // Intelligent protocol handling
            if (!cleanUrl.startsWith("http")) {
                cleanUrl = "http://" + cleanUrl;
            }

            // Only add port 8080 if it's an IP address and lacks a port
            const isIP = /^(http|https):\/\/\d+\.\d+\.\d+\.\d+/.test(cleanUrl);
            const hasPort = /:\d+$/.test(cleanUrl);

            if (isIP && !hasPort) {
                cleanUrl += ":8080";
            }
            // For ngrok/global domains, we usually want to KEEP https if provided, or default to http.
            // But browsers will block http requests from https dashboard.
            // If the user visited the dashboard via HTTPS, the API must be HTTPS.
            if (window.location.protocol === 'https:' && cleanUrl.startsWith('http:')) {
                cleanUrl = cleanUrl.replace('http:', 'https:');
            }

            localStorage.setItem('police_server_url', cleanUrl);
            localStorage.setItem('admin_token', 'LOGGED_IN_123'); // Simul Auth
            window.location.href = 'dashboard.html';
        } else {
            alert("Please enter the server URL");
        }
    });

    // Auto-fill if exists
    const saved = localStorage.getItem('police_server_url');
    if (saved) document.getElementById('serverUrl').value = saved;
}
