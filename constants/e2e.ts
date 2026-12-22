import type { MockRegistry } from "@/api/mock/registry";

export type Scenario = "member" | "signup" | "failure" | "analysis" | "expired";

export interface TestSession {
  start: (scenario: Scenario) => string;
  register: (registry: MockRegistry) => void;
  cameraPermission: { readonly granted: boolean };
  pickGalleryImage: () => Promise<string>;
}

// Metro resolves this module to the fixture only for the EAS e2e profile.
export const testSession: TestSession | null = null;
