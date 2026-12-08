import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { api } from "@/lib/api";
import { queryKeys } from "@/lib/query";
import { useToast } from "@/hooks/use-toast";
import { Loader2 } from "lucide-react";

export default function Profile() {
    const { toast } = useToast();
    const queryClient = useQueryClient();

    const profileQuery = useQuery({
        queryKey: ["auth", "profile"],
        queryFn: api.auth.getProfile,
    });

    const [name, setName] = useState("");
    const [phone, setPhone] = useState("");
    const [email, setEmail] = useState("");
    const [address, setAddress] = useState("");
    const [gender, setGender] = useState("");
    const [dob, setDob] = useState("");
    const [emergencyContact, setEmergencyContact] = useState("");
    const [emergencyContact2, setEmergencyContact2] = useState("");
    const [height, setHeight] = useState("");
    const [weight, setWeight] = useState("");
    const [isSaving, setIsSaving] = useState(false);

    useEffect(() => {
        const profile = profileQuery.data?.profile;
        if (!profile) return;
        setName(profile.name || "");
        setPhone(profile.mobile || "");
        setEmail(profile.email || "");
        setAddress(profile.address || "");
        setGender(profile.gender || "");
        setDob(profile.dob || "");
        setEmergencyContact(profile.emergencyContact || "");
        setEmergencyContact2(profile.emergencyContact2 || "");
        setHeight(profile.height ? String(profile.height) : "");
        setWeight(profile.weight ? String(profile.weight) : "");
    }, [profileQuery.data]);

    const handleSave = async (e: React.FormEvent) => {
        e.preventDefault();
        setIsSaving(true);
        try {
            await api.auth.updateProfile({
                name: name.trim() || undefined,
                mobile: phone.trim() || undefined,
                email: email.trim() || undefined,
                address: address.trim() || undefined,
                gender: gender || undefined,
                dob: dob || undefined,
                emergencyContact: emergencyContact.trim() || undefined,
                emergencyContact2: emergencyContact2.trim() || undefined,
                height: height ? Number(height) : undefined,
                weight: weight ? Number(weight) : undefined,
            });

            // Refresh both the profile form data and the session (name/email shown in the header/sidebar)
            await queryClient.invalidateQueries({ queryKey: ["auth", "profile"] });
            await queryClient.invalidateQueries({ queryKey: queryKeys.auth.session });

            toast({ title: "Profile updated", description: "Your changes have been saved." });
        } catch (err) {
            const message = err instanceof Error ? err.message : "Failed to update profile";
            toast({ title: "Error", description: message, variant: "destructive" });
        } finally {
            setIsSaving(false);
        }
    };

    if (profileQuery.isLoading) {
        return (
            <DashboardLayout title="My Profile">
                <div className="flex items-center justify-center py-24">
                    <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
                </div>
            </DashboardLayout>
        );
    }

    return (
        <DashboardLayout title="My Profile">
            <Card className="max-w-2xl">
                <CardHeader>
                    <CardTitle>Edit Profile</CardTitle>
                    <CardDescription>Update your personal details. Changes are saved immediately.</CardDescription>
                </CardHeader>
                <CardContent>
                    <form onSubmit={handleSave} className="space-y-4">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div className="space-y-2">
                                <Label htmlFor="name">Full Name</Label>
                                <Input id="name" value={name} onChange={(e) => setName(e.target.value)} disabled={isSaving} />
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="phone">Phone</Label>
                                <Input id="phone" value={phone} onChange={(e) => setPhone(e.target.value)} disabled={isSaving} />
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="email">Email</Label>
                                <Input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} disabled={isSaving} />
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="gender">Gender</Label>
                                <Input id="gender" value={gender} onChange={(e) => setGender(e.target.value)} disabled={isSaving} />
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="dob">Date of Birth</Label>
                                <Input id="dob" value={dob} onChange={(e) => setDob(e.target.value)} placeholder="YYYY-MM-DD" disabled={isSaving} />
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="address">Address</Label>
                                <Input id="address" value={address} onChange={(e) => setAddress(e.target.value)} disabled={isSaving} />
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="emergencyContact">Emergency Contact</Label>
                                <Input id="emergencyContact" value={emergencyContact} onChange={(e) => setEmergencyContact(e.target.value)} disabled={isSaving} />
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="emergencyContact2">Emergency Contact 2</Label>
                                <Input id="emergencyContact2" value={emergencyContact2} onChange={(e) => setEmergencyContact2(e.target.value)} disabled={isSaving} />
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="height">Height (cm)</Label>
                                <Input id="height" type="number" value={height} onChange={(e) => setHeight(e.target.value)} disabled={isSaving} />
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="weight">Weight (kg)</Label>
                                <Input id="weight" type="number" value={weight} onChange={(e) => setWeight(e.target.value)} disabled={isSaving} />
                            </div>
                        </div>

                        <Button type="submit" disabled={isSaving}>
                            {isSaving ? "Saving..." : "Save Changes"}
                        </Button>
                    </form>
                </CardContent>
            </Card>
        </DashboardLayout>
    );
}
