import config from "@/config/sentrynet.config.json";

export type SentryNetConfig = typeof config;

export const sentryNetConfig: SentryNetConfig = config;
