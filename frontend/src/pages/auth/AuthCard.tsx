import type { ReactNode } from "react";
import { Panel, SparkIcon } from "@/shared/ui";

/** Карточка входа и регистрации (экраны 04, 05): 420 px по центру, искра + заголовок. */
export function AuthCard({ title, children, footer }: { title: string; children: ReactNode; footer?: ReactNode }) {
  return (
    <div className="flex justify-center pt-4 sm:pt-16">
      <Panel className="flex w-full max-w-105 flex-col gap-6 p-6 sm:p-8">
        <div className="flex items-center gap-3">
          <SparkIcon size={24} className="text-accent" />
          <h1 className="text-display-md font-bold text-text">{title}</h1>
        </div>
        {children}
        {footer && <p className="text-base text-text-muted">{footer}</p>}
      </Panel>
    </div>
  );
}
