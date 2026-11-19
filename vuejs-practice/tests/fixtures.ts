// Created only inside the temporary test database by global-setup.ts.
export const safetyAccounts = ["author", "reader"].map((role, index) => ({
  userId: `safety_${role}`,
  email: `safety_${role}@example.com`,
  phone_number: `0107000000${index}`,
  password: "secure-password",
}));

export const adminAccount = {
  userId: "dashboard_admin",
  email: "dashboard_admin@example.com",
  phone_number: "01070000002",
  password: "secure-password",
};

export const suspendedAccount = {
  userId: "dashboard_suspended",
  email: "dashboard_suspended@example.com",
  phone_number: "01070000003",
  password: "secure-password",
};

export const reportedPostTitle = "관리자 신고 대상 테스트 글";
