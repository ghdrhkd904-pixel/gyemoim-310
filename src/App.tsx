import { motion } from "motion/react";
import { AppShell } from "./components/layout/AppShell";
import { Spinner } from "./components/ui/basics";
import { FeesPage } from "./features/fees/FeesPage";
import { HomePage } from "./features/home/HomePage";
import { InboxPage } from "./features/import/InboxPage";
import { MeetingDetail } from "./features/meetings/MeetingDetail";
import { MeetingsPage } from "./features/meetings/MeetingsPage";
import { ReportsPage } from "./features/reports/ReportsPage";
import { Welcome } from "./features/onboarding/Welcome";
import { SettingsPage } from "./features/settings/SettingsPage";
import { useStore } from "./store/AppStore";
import { useRoute } from "./store/route";

export default function App() {
  const { data, loading } = useStore();
  const { route, param } = useRoute();

  if (loading)
    return (
      <div className="flex min-h-dvh items-center justify-center">
        <Spinner className="h-10 w-10" />
      </div>
    );
  if (!data) return <Welcome />;

  // 리포트 안에서 항목만 바꿀 때는 화면 전환 효과 없이
  const key = route === "meeting" ? `meeting/${param}` : route;
  return (
    <AppShell route={route}>
      <motion.div key={key} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.18, ease: "easeOut" }}>
        {route === "home" ? (
          <HomePage />
        ) : (
          // 홈만 PC에서 넓게(2단), 나머지 화면은 읽기 편한 폭으로
          <div className="mx-auto max-w-[640px]">
            {route === "fees" && <FeesPage />}
            {route === "inbox" && <InboxPage />}
            {route === "settings" && <SettingsPage />}
            {route === "meetings" && <MeetingsPage />}
            {route === "meeting" && <MeetingDetail id={param} />}
            {route === "reports" && <ReportsPage param={param} />}
          </div>
        )}
      </motion.div>
    </AppShell>
  );
}
