import { create } from "zustand";

const storedUser = (() => {
  try { return JSON.parse(localStorage.getItem("dcw-user")); }
  catch { return null; }
})();

export const useAuth = create((set) => ({
  user: storedUser,
  token: localStorage.getItem("dcw-token"),
  setSession: ({ token, user }) => {
    localStorage.setItem("dcw-token", token);
    localStorage.setItem("dcw-user", JSON.stringify(user));
    set({ token, user });
  },
  updateUser: (user) => {
    localStorage.setItem("dcw-user", JSON.stringify(user));
    set({ user });
  },
  logout: () => {
    localStorage.removeItem("dcw-token");
    localStorage.removeItem("dcw-user");
    set({ token: null, user: null });
  },
}));

