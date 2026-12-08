export type OtpRecord = {
    otp: string;
    expiry: number;
};

const store = new Map<string, OtpRecord>();

export const otpStore = {
    async get(key: string): Promise<OtpRecord | undefined> {
        return store.get(key);
    },
    async set(key: string, record: OtpRecord): Promise<void> {
        store.set(key, record);
    },
    async delete(key: string): Promise<void> {
        store.delete(key);
    }
};
