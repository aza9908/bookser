/** After a guest's first tale, once: a parent can keep the coins with one button, or later. */
import { useEffect, useState } from "react";
import { useLocation, useSearch } from "wouter";
import { useAuth } from "@/hooks/useAuth";
import { getProfile } from "@/lib/firestore";
import { SignIn } from "./SignIn";
import { saveOffered } from "./state";

export default function SavePage() {
  const auth = useAuth();
  const { user } = auth;
  const [, navigate] = useLocation();
  const id = new URLSearchParams(useSearch()).get("profile") ?? "";
  const [coins, setCoins] = useState(0);
  const uid = user?.uid;
  useEffect(() => {
    if (!uid || !id) return;
    saveOffered(uid);
    let active = true;
    void getProfile(uid, id).then(p => { if (active) setCoins(p?.coins ?? 0); }).catch(() => {});
    return () => { active = false; };
  }, [uid, id]);
  const home = () => navigate("/home?profile=" + encodeURIComponent(id), { replace: true });
  return <SignIn auth={auth} reason="coins" guestProfile={id} coins={coins} onBack={home} onGuest={home} />;
}
