// src/auth.js
import { ref } from "vue";

// 새로고침 시점에도 localStorage에 토큰이 남아있다면 초기값을 true로 설정
export const isLoggedIn = ref(!!localStorage.getItem("accessToken"));

// 로그인 성공 시 호출할 함수
export function login(token) {
  localStorage.setItem("accessToken", token);
  isLoggedIn.value = true; // 반응형 변수 값을 바꿔주어 Vue가 즉시 화면을 다시 그리게 함
}

// 로그아웃 시 호출할 함수
export function logout() {
  localStorage.removeItem("accessToken");
  isLoggedIn.value = false;
}
