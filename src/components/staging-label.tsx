export function StagingLabel() {
  const host = "room-ledger-demo.vercel.app";
  const origin = process.env.BETTER_AUTH_URL?.replace(/\/$/, "");
  if (
    process.env.VERCEL_PROJECT_PRODUCTION_URL !== host &&
    origin !== `https://${host}`
  )
    return null;

  return (
    <span className="mx-auto mt-0.5 block w-fit rounded-full bg-amber-100 px-2 py-0.5 font-semibold text-[11px] text-amber-950 leading-4 print:hidden">
      Thử nghiệm · Dữ liệu giả
    </span>
  );
}
