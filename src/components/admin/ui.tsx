import { cn } from "@/lib/utils";

export function PageHeader({ title, description, children }: { title: string; description?: string; children?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between md:mb-8">
      <div>
        <h1 className="font-serif text-[30px] leading-tight md:text-[34px]">{title}</h1>
        {description && <p className="mt-1 max-w-2xl text-sm text-muted">{description}</p>}
      </div>
      {children && <div className="flex flex-wrap gap-2">{children}</div>}
    </div>
  );
}

export function Card({ className, children }: { className?: string; children: React.ReactNode }) {
  return <div className={cn("rounded-lg border border-line bg-white", className)}>{children}</div>;
}

export function CardHeader({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3.5 md:px-5 md:py-4">
      <h2 className="text-sm font-medium">{title}</h2>
      {children}
    </div>
  );
}

const statusStyles: Record<string, string> = {
  PENDING: "bg-[#F5EAD0] text-[#6E520F]",
  CONFIRMED: "bg-[#E2E8F1] text-[#2B4569]",
  SHIPPED: "bg-[#ECE3EC] text-[#5A3159]",
  DELIVERED: "bg-[#E2ECE3] text-[#335A3A]",
  CANCELLED: "bg-[#F4E1E3] text-[#8F0F2D]",
};

export function StatusBadge({ status }: { status: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium capitalize", statusStyles[status] ?? "bg-sand")}>
      {status.toLowerCase()}
    </span>
  );
}

export function Th({ children, className }: { children?: React.ReactNode; className?: string }) {
  return <th className={cn("px-5 py-3 text-left text-xs font-medium text-muted", className)}>{children}</th>;
}

export function Td({ children, className }: { children?: React.ReactNode; className?: string }) {
  return <td className={cn("px-5 py-3.5 align-middle", className)}>{children}</td>;
}

export function Empty({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="px-5 py-16 text-center">
      <p className="font-serif text-2xl">{title}</p>
      {children && <div className="mt-2 text-sm text-muted">{children}</div>}
    </div>
  );
}
