import { SessionRoom } from "@/features/group/SessionRoom";

export default async function GroupRoomPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <SessionRoom token={token} />;
}
