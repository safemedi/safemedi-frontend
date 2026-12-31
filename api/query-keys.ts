export const queryKeys = {
  auth: {
    login: ["auth", "login"] as const,
    logout: ["auth", "logout"] as const,
    connections: ["auth", "connections"] as const,
    connect: ["auth", "connect"] as const,
  },
  dashboard: {
    markRecords: ["dashboard", "mark-records"] as const,
    todayMedicationSchedules: ["dashboard", "medication-records", "today"] as const,
  },
  medications: {
    all: ["medications"] as const,
    records: (type: string, date: string, familyId?: number) =>
      ["medications", "records", type, date, familyId ?? "self"] as const,
    statistics: (startDate: string, endDate: string) =>
      ["medications", "statistics", startDate, endDate] as const,
  },
  user: {
    updateProfile: ["user", "update-profile"] as const,
    registerDeviceToken: ["user", "device-token", "register"] as const,
    me: ["user", "me"] as const,
    deleteAccount: ["user", "delete-account"] as const,
  },
  family: {
    medicalSummary: (familyId?: number) => ["family", "medical-summary", familyId] as const,
    todayMedicationSchedules: (familyId?: number) =>
      ["family", "medication-records", "today", familyId] as const,
    list: ["family", "list"] as const,
    invitation: (token: string) => ["family", "invitation", token] as const,
  },
  profile: {
    families: ["family", "list"] as const,
    notificationSettings: ["profile", "notification-settings"] as const,
    searchDrugAllergies: (keyword: string) =>
      ["profile", "drug-allergies", "search", keyword] as const,
    searchDiseases: (keyword: string) => ["profile", "diseases", "search", keyword] as const,
  },
  prescriptions: {
    update: ["prescriptions", "update"] as const,
    list: ["prescriptions", "list"] as const,
    detail: (prescriptionId: number) => ["prescriptions", "detail", prescriptionId] as const,
  },
  scan: {
    extractPrescription: ["scan", "prescription", "extract"] as const,
    createPrescription: ["scan", "prescription", "create"] as const,
    analyzeIngredients: ["scan", "ingredients", "analyze"] as const,
    searchDrugs: (keyword: string) => ["scan", "drugs", "search", keyword] as const,
  },
  map: {
    nearbyFacilities: (
      latitude: number,
      longitude: number,
      category: "all" | "pharmacy" | "emergency",
      keyword: string,
    ) => ["map", "nearby-facilities", latitude, longitude, category, keyword] as const,
  },
  notification: {
    list: (page: number, size: number) => ["notification", "list", page, size] as const,
    unreadCount: ["notification", "unread-count"] as const,
  },
} as const;
