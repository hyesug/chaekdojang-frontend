import type { Metadata } from "next";

// 개인 쪽지함은 검색에 올리지 않는다 (robots.ts 에서도 /messages 를 막는다)
export const metadata: Metadata = {
  title: "쪽지함",
  robots: { index: false, follow: false },
};

export default function MessagesLayout({ children }: { children: React.ReactNode }) {
  return children;
}
