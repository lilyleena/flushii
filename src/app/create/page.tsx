import { Suspense } from "react";
import { CreateFlow } from "@/features/create/CreateFlow";
import { Loader } from "@/components/ui/Pixel";

export default function CreatePage() {
  return (
    <Suspense fallback={<Loader />}>
      <CreateFlow />
    </Suspense>
  );
}
