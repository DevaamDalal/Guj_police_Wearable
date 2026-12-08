import { useAlertNotifications } from "@/hooks/useAlertNotifications";

/**
 * Renders nothing; exists so the alert siren runs for the whole authenticated
 * session rather than only while an alert feed happens to be on screen.
 *
 * Mounted inside the router (it navigates on notification click) and only when
 * signed in (the feed is an authenticated endpoint).
 */
const AlertMonitor = () => {
    useAlertNotifications();
    return null;
};

export default AlertMonitor;
