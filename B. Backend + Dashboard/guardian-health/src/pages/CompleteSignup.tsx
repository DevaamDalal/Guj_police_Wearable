import { useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { api } from "@/lib/api";
import { queryKeys } from "@/lib/query";
import { useToast } from "@/hooks/use-toast";
import { AlertCircle, CheckCircle2, UserCheck } from "lucide-react";

/** Mirrors validatePasswordStrength() on the server. */
function validatePassword(password: string): string | null {
    if (password.length < 8) return "Password must be at least 8 characters long";
    if (!/[A-Z]/.test(password)) return "Password must contain at least one uppercase letter";
    if (!/[a-z]/.test(password)) return "Password must contain at least one lowercase letter";
    if (!/[0-9]/.test(password)) return "Password must contain at least one digit";
    if (!/[!@#$%^&*(),.?":{}|<>]/.test(password)) {
        return "Password must contain at least one special character";
    }
    return null;
}

export default function CompleteSignup() {
    const location = useLocation();
    const navigate = useNavigate();
    const { toast } = useToast();
    const queryClient = useQueryClient();

    const [name, setName] = useState("");
    const [karmyogiId, setKarmyogiId] = useState("");
    const [phone, setPhone] = useState("");
    const [emergencyContact, setEmergencyContact] = useState("");
    const [height, setHeight] = useState("");
    const [weight, setWeight] = useState("");
    const [password, setPassword] = useState("");
    const [confirmPassword, setConfirmPassword] = useState("");
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState("");
    const [success, setSuccess] = useState(false);

    const token = new URLSearchParams(location.search).get("token");

    if (!token) {
        return (
            <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-purple-900 via-purple-800 to-purple-900 p-4">
                <Card className="w-full max-w-md">
                    <CardHeader className="space-y-2">
                        <CardTitle className="flex items-center gap-2">
                            <AlertCircle className="w-5 h-5 text-destructive" />
                            Invalid Setup Link
                        </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-4">
                        <p className="text-sm text-muted-foreground">
                            This account setup link is missing or invalid. Please contact your administrator for a new invite.
                        </p>
                        <Button className="w-full" onClick={() => navigate("/login")}>
                            Back to Login
                        </Button>
                    </CardContent>
                </Card>
            </div>
        );
    }

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError("");

        if (!password || !confirmPassword) {
            setError("Please set a password");
            return;
        }
        const passwordProblem = validatePassword(password);
        if (passwordProblem) {
            setError(passwordProblem);
            return;
        }
        if (password !== confirmPassword) {
            setError("Passwords do not match");
            return;
        }
        if (phone.trim() && !/^[0-9]{10}$/.test(phone.trim())) {
            setError("Phone number must be 10 digits");
            return;
        }

        setIsLoading(true);
        try {
            const response = await api.auth.completeInvite({
                token,
                password,
                name: name.trim() || undefined,
                badgeId: karmyogiId.trim() || undefined,
                phone: phone.trim() || undefined,
                emergencyContact: emergencyContact.trim() || undefined,
                height: height ? Number(height) : undefined,
                weight: weight ? Number(weight) : undefined,
            });

            queryClient.setQueryData(queryKeys.auth.session, {
                user: response.user,
                sessionUser: response.user,
            });
            await queryClient.invalidateQueries({ queryKey: queryKeys.auth.session });

            setSuccess(true);
            toast({
                title: "Account ready",
                description: "Your account has been set up. Redirecting...",
            });
            setTimeout(() => navigate("/dashboard"), 1500);
        } catch (err) {
            const message = err instanceof Error ? err.message : "Failed to complete signup";
            setError(message);
            toast({ title: "Error", description: message, variant: "destructive" });
        } finally {
            setIsLoading(false);
        }
    };

    if (success) {
        return (
            <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-purple-900 via-purple-800 to-purple-900 p-4">
                <Card className="w-full max-w-md">
                    <CardHeader className="space-y-2">
                        <CardTitle className="flex items-center gap-2 text-green-600">
                            <CheckCircle2 className="w-5 h-5" />
                            Account Set Up
                        </CardTitle>
                    </CardHeader>
                    <CardContent>
                        <p className="text-sm text-muted-foreground">
                            You're all set. Taking you to your dashboard...
                        </p>
                    </CardContent>
                </Card>
            </div>
        );
    }

    return (
        <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-purple-900 via-purple-800 to-purple-900 p-4">
            <Card className="w-full max-w-lg">
                <CardHeader className="space-y-2">
                    <CardTitle className="flex items-center gap-2">
                        <UserCheck className="w-5 h-5" />
                        Set Up Your Account
                    </CardTitle>
                    <CardDescription>
                        Set a password and fill in your details to finish setting up your officer account.
                        Anything left blank can be filled in later from your profile page.
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    <form onSubmit={handleSubmit} className="space-y-4">
                        {error && (
                            <div className="p-3 rounded-lg bg-destructive/10 border border-destructive/30 flex gap-2 text-sm text-destructive">
                                <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
                                <span>{error}</span>
                            </div>
                        )}

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div className="space-y-2">
                                <Label htmlFor="name">Full Name</Label>
                                <Input id="name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Your full name" disabled={isLoading} />
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="karmyogiId">Karmyogi ID</Label>
                                <Input id="karmyogiId" value={karmyogiId} onChange={(e) => setKarmyogiId(e.target.value)} placeholder="Assigned Karmyogi ID" disabled={isLoading} />
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="phone">Phone</Label>
                                <Input id="phone" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="10-digit phone number" disabled={isLoading} />
                                <p className="text-xs text-muted-foreground">Shared with the control room.</p>
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="emergencyContact">Emergency Contact</Label>
                                <Input id="emergencyContact" value={emergencyContact} onChange={(e) => setEmergencyContact(e.target.value)} placeholder="10-digit phone number" disabled={isLoading} />
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="height">Height (cm)</Label>
                                <Input id="height" type="number" value={height} onChange={(e) => setHeight(e.target.value)} placeholder="e.g. 172" disabled={isLoading} />
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="weight">Weight (kg)</Label>
                                <Input id="weight" type="number" value={weight} onChange={(e) => setWeight(e.target.value)} placeholder="e.g. 70" disabled={isLoading} />
                            </div>
                        </div>

                        <div className="space-y-2">
                            <Label htmlFor="password">New Password *</Label>
                            <Input
                                id="password"
                                type="password"
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                placeholder="Choose a password"
                                disabled={isLoading}
                                minLength={6}
                            />
                            <p className="text-xs text-muted-foreground">
                                At least 8 characters with an uppercase letter, a lowercase letter, a digit and a special character.
                            </p>
                        </div>

                        <div className="space-y-2">
                            <Label htmlFor="confirm">Confirm Password *</Label>
                            <Input
                                id="confirm"
                                type="password"
                                value={confirmPassword}
                                onChange={(e) => setConfirmPassword(e.target.value)}
                                placeholder="Confirm password"
                                disabled={isLoading}
                            />
                        </div>

                        <Button type="submit" className="w-full" disabled={isLoading}>
                            {isLoading ? "Setting up..." : "Complete Setup"}
                        </Button>
                    </form>
                </CardContent>
            </Card>
        </div>
    );
}
