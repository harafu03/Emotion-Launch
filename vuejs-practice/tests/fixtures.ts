// Created only inside the temporary test database by global-setup.ts.
export const safetyAccounts = ["author", "reader"].map((role, index) => ({
  userId: `safety_${role}`,
  email: `safety_${role}@example.com`,
  phone_number: `0107000000${index}`,
  password: "secure-password",
}));
