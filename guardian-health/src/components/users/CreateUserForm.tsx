import { useEffect, useMemo, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { UserPlus } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { api } from "@/lib/api";
import { useDistrictsQuery, queryKeys } from "@/lib/query";
import { toast } from "@/hooks/use-toast";
import {
    ROLE_LABELS,
    creatableRoles as rolesCreatableBy,
    isDivisionHead,
    isStationScoped,
    isSuperAdmin,
    type UserRole,
} from "@/types/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

type DistrictOption = {
    id: string;
    name: string;
};

type StationOption = {
    id: string;
    name: string;
    subdistrictName: string;
    districtId: string;
    districtName: string;
};

type CreateUserFormProps = {
    mode?: "card" | "embedded";
    title?: string;
    description?: string;
    submitLabel?: string;
    onCancel?: () => void;
    onSuccess?: () => Promise<void> | void;
    onSubmittingChange?: (submitting: boolean) => void;
    className?: string;
};

const DEFAULT_TITLE = "Invite User";

export function CreateUserForm({
    mode = "card",
    title = DEFAULT_TITLE,
    description,
    submitLabel = "Send Invite",
    onCancel,
    onSuccess,
    onSubmittingChange,
    className,
}: CreateUserFormProps) {
    const { user } = useAuth();
    const queryClient = useQueryClient();
    const districtsQuery = useDistrictsQuery();

    // An admin only has to supply an email, a role and a station. The optional
    // details below are a convenience — the officer fills in whatever is left
    // blank when they follow their invite link.
    const [newUserEmail, setNewUserEmail] = useState("");
    const [newUserRole, setNewUserRole] = useState<UserRole>("SUBDISTRICT_OFFICER");
    const [selectedDistrict, setSelectedDistrict] = useState("");
    const [selectedStation, setSelectedStation] = useState("");

    const [showOptional, setShowOptional] = useState(false);
    const [newUserName, setNewUserName] = useState("");
    const [newUserRank, setNewUserRank] = useState("");
    const [newUserKarmyogiId, setNewUserKarmyogiId] = useState("");
    const [newUserPhone, setNewUserPhone] = useState("");

    const createUserMutation = useMutation({ mutationFn: api.users.create });

    const districts = useMemo<DistrictOption[]>(
        () => (districtsQuery.data?.districts ?? []).map((district) => ({ id: district.id, name: district.name })),
        [districtsQuery.data?.districts],
    );

    const stations = useMemo<StationOption[]>(
        () =>
            (districtsQuery.data?.districts ?? []).flatMap((district) =>
                district.subdistricts.flatMap((subdistrict) =>
                    subdistrict.stations.map((station) => ({
                        id: station.id,
                        name: station.name,
                        subdistrictName: subdistrict.name,
                        districtId: district.id,
                        districtName: district.name,
                    })),
                ),
            ),
        [districtsQuery.data?.districts],
    );

    const creatableRoles = useMemo<UserRole[]>(() => rolesCreatableBy(user?.role), [user?.role]);

    const availableDistricts = useMemo(() => {
        if (!user) return [];
        if (isSuperAdmin(user.role)) return districts;
        return districts.filter((district) => district.id === user.districtId);
    }, [districts, user]);

    const availableStations = useMemo(() => {
        if (!user) return [];
        if (isStationScoped(user.role)) {
            return stations.filter((station) => station.id === user.stationId);
        }
        const districtToUse = isDivisionHead(user.role) ? user.districtId : selectedDistrict;
        if (!districtToUse) return [];
        return stations.filter((station) => station.districtId === districtToUse);
    }, [selectedDistrict, stations, user]);

    const selectedStationMeta = useMemo(
        () => stations.find((station) => station.id === selectedStation),
        [selectedStation, stations],
    );

    const resolvedDescription = useMemo(() => {
        if (description) return description;
        if (!user) return "";
        if (isSuperAdmin(user.role)) {
            return "Assign an email address, a role and a police station. The officer receives an invite and completes their own profile.";
        }
        if (isDivisionHead(user.role)) {
            return "Invite users to any police station within your division. They complete their own profile from the emailed link.";
        }
        return "Invite users to your own police station. They complete their own profile from the emailed link.";
    }, [description, user]);

    useEffect(() => {
        if (!user) return;
        if (isSuperAdmin(user.role)) {
            if (!selectedDistrict && availableDistricts.length > 0) {
                setSelectedDistrict(availableDistricts[0].id);
            }
            return;
        }

        if (user.districtId && selectedDistrict !== user.districtId) {
            setSelectedDistrict(user.districtId);
        }
    }, [availableDistricts, selectedDistrict, user]);

    useEffect(() => {
        if (creatableRoles.length === 0) return;
        if (!creatableRoles.includes(newUserRole)) {
            setNewUserRole(creatableRoles[0]);
        }
    }, [creatableRoles, newUserRole]);

    useEffect(() => {
        if (availableStations.length === 0) {
            setSelectedStation("");
            return;
        }

        if (!availableStations.some((station) => station.id === selectedStation)) {
            setSelectedStation(availableStations[0].id);
        }
    }, [availableStations, selectedStation]);

    const resetForm = () => {
        setNewUserEmail("");
        setNewUserName("");
        setNewUserRank("");
        setNewUserKarmyogiId("");
        setNewUserPhone("");
        setShowOptional(false);
        setNewUserRole(creatableRoles[0] || "SUBDISTRICT_OFFICER");
    };

    const validateForm = (): string | null => {
        const email = newUserEmail.trim();

        if (!email) {
            return "Email address is required — the invite is sent there";
        }

        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            return "Invalid email address";
        }

        if (!selectedStation) {
            return "Police station is required";
        }

        if (newUserPhone.trim() && !/^[0-9]{10}$/.test(newUserPhone.trim())) {
            return "Phone number must be 10 digits";
        }

        return null;
    };

    const handleCreateUser = async () => {
        const validationError = validateForm();

        if (validationError) {
            toast({
                title: "Validation Error",
                description: validationError,
                variant: "destructive",
            });

            return;
        }

        onSubmittingChange?.(true);
        try {
            const result = await createUserMutation.mutateAsync({
                email: newUserEmail.trim(),
                role: newUserRole,
                stationId: selectedStation,
                name: newUserName.trim() || undefined,
                rank: newUserRank.trim() || undefined,
                badgeId: newUserKarmyogiId.trim() || undefined,
                phone: newUserPhone.trim() || undefined,
            });

            toast({
                title: result.inviteEmailSent ? "Invite sent" : "Account created",
                description: result.inviteEmailSent
                    ? `${newUserEmail.trim()} has been emailed a setup link as ${ROLE_LABELS[newUserRole]}.`
                    : `Account created as ${ROLE_LABELS[newUserRole]}, but the invite email could not be sent${
                          result.inviteEmailError ? `: ${result.inviteEmailError}` : ""
                      }. You can resend it by recreating the invite once email is configured.`,
                variant: result.inviteEmailSent ? undefined : "destructive",
            });

            resetForm();
            await queryClient.invalidateQueries({ queryKey: queryKeys.users.officers() });
            await onSuccess?.();
        } catch (error) {
            const message = error instanceof Error ? error.message : "Failed to create user";
            toast({ title: "Error", description: message, variant: "destructive" });
        } finally {
            onSubmittingChange?.(false);
        }
    };

    const formFields = (
        <>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                    <Label>Email Address *</Label>
                    <Input
                        type="email"
                        value={newUserEmail}
                        onChange={(e) => setNewUserEmail(e.target.value)}
                        placeholder="officer@suratpolice.gov.in"
                    />
                </div>
                <div className="space-y-2">
                    <Label>User Role *</Label>
                    <Select value={newUserRole} onValueChange={(value) => setNewUserRole(value as UserRole)}>
                        <SelectTrigger>
                            <SelectValue placeholder="Select user role" />
                        </SelectTrigger>
                        <SelectContent>
                            {creatableRoles.map((role) => (
                                <SelectItem key={role} value={role}>
                                    {ROLE_LABELS[role]}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                </div>
                <div className="space-y-2">
                    <Label>District *</Label>
                    <Select
                        value={selectedDistrict}
                        onValueChange={setSelectedDistrict}
                        disabled={!isSuperAdmin(user?.role)}
                    >
                        <SelectTrigger>
                            <SelectValue placeholder="Select district" />
                        </SelectTrigger>
                        <SelectContent>
                            {availableDistricts.map((district) => (
                                <SelectItem key={district.id} value={district.id}>
                                    {district.name}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                </div>
                <div className="space-y-2">
                    <Label>Police Station *</Label>
                    <Select
                        value={selectedStation}
                        onValueChange={setSelectedStation}
                        disabled={availableStations.length === 0 || isStationScoped(user?.role)}
                    >
                        <SelectTrigger>
                            <SelectValue placeholder="Select police station" />
                        </SelectTrigger>
                        <SelectContent>
                            {availableStations.map((station) => (
                                <SelectItem key={station.id} value={station.id}>
                                    {station.name} ({station.subdistrictName})
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                </div>
            </div>

            <div className="rounded-lg border border-border bg-muted/40 p-3 space-y-3">
                <button
                    type="button"
                    onClick={() => setShowOptional((value) => !value)}
                    className="text-sm font-medium text-foreground hover:underline"
                >
                    {showOptional ? "Hide" : "Add"} optional details
                </button>
                <p className="text-xs text-muted-foreground">
                    Everything below is optional. The officer supplies their own name, Karmyogi ID, password
                    and health details when they open the invite link.
                </p>

                {showOptional && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
                        <div className="space-y-2">
                            <Label>Full Name</Label>
                            <Input
                                value={newUserName}
                                onChange={(e) => setNewUserName(e.target.value)}
                                placeholder="Enter full name"
                            />
                        </div>
                        <div className="space-y-2">
                            <Label>Rank</Label>
                            <Input
                                value={newUserRank}
                                onChange={(e) => setNewUserRank(e.target.value)}
                                placeholder="Constable / PSI / PI"
                            />
                        </div>
                        <div className="space-y-2">
                            <Label>Karmyogi ID</Label>
                            <Input
                                value={newUserKarmyogiId}
                                onChange={(e) => setNewUserKarmyogiId(e.target.value)}
                                placeholder="Enter unique Karmyogi ID"
                            />
                        </div>
                        <div className="space-y-2">
                            <Label>Phone</Label>
                            <Input
                                value={newUserPhone}
                                onChange={(e) => setNewUserPhone(e.target.value)}
                                placeholder="10-digit phone number"
                            />
                        </div>
                    </div>
                )}
            </div>

            {selectedStationMeta && (
                <p className="text-xs text-muted-foreground">
                    Assignment: {selectedStationMeta.name} • {selectedStationMeta.subdistrictName} • {selectedStationMeta.districtName}
                </p>
            )}

            <div className="flex gap-2 justify-end">
                {onCancel && (
                    <Button variant="outline" onClick={onCancel}>
                        Cancel
                    </Button>
                )}
                <Button onClick={handleCreateUser} className="gap-2" disabled={createUserMutation.isPending}>
                    <UserPlus className="w-4 h-4" />
                    {createUserMutation.isPending ? "Sending..." : submitLabel}
                </Button>
            </div>
        </>
    );

    if (mode === "embedded") {
        return <div className={className ? `space-y-4 ${className}` : "space-y-4"}>{formFields}</div>;
    }

    return (
        <Card className={className}>
            <CardHeader className="pb-4">
                <CardTitle className="text-lg flex items-center gap-2">
                    <UserPlus className="w-5 h-5 text-primary" />
                    {title}
                </CardTitle>
                {resolvedDescription && <CardDescription>{resolvedDescription}</CardDescription>}
            </CardHeader>
            <CardContent className="space-y-4">{formFields}</CardContent>
        </Card>
    );
}

export default CreateUserForm;
