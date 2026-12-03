import { ActionButton } from "@/components/ui/actions";
import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";
import { STATUS_ICONS } from "@/components/ui/icons";

const alertVariants = cva(
  "relative w-full rounded-lg border p-4 [&>svg~*]:pl-7 [&>svg+div]:translate-y-[-3px] [&>svg]:absolute [&>svg]:left-4 [&>svg]:top-4",
  {
    variants: {
      variant: {
        default:
          "bg-slate-800 border-slate-700 text-slate-200 [&>svg]:text-slate-400",
        destructive:
          "bg-red-950/50 border-red-500/30 text-red-200 [&>svg]:text-red-400",
        success:
          "bg-emerald-950/50 border-emerald-500/30 text-emerald-200 [&>svg]:text-emerald-400",
        warning:
          "bg-amber-950/50 border-amber-500/30 text-amber-200 [&>svg]:text-amber-400",
        info: "bg-blue-950/50 border-blue-500/30 text-blue-200 [&>svg]:text-blue-400",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
);

const Alert = React.forwardRef<
  HTMLDivElement,
  React.HTMLAttributes<HTMLDivElement> &
    VariantProps<typeof alertVariants> & {
      onClose?: () => void;
      icon?: React.ReactNode;
    }
>(({ className, variant, children, onClose, icon, ...props }, ref) => {
  const defaultIcons = {
    default: <STATUS_ICONS.info className="h-4 w-4" />,
    destructive: <STATUS_ICONS.error className="h-4 w-4" />,
    success: <STATUS_ICONS.success className="h-4 w-4" />,
    warning: <STATUS_ICONS.warning className="h-4 w-4" />,
    info: <STATUS_ICONS.info className="h-4 w-4" />,
  };

  const displayIcon = icon ?? defaultIcons[variant || "default"];

  return (
    <div
      ref={ref}
      role="alert"
      className={cn(alertVariants({ variant }), className)}
      {...props}
    >
      {displayIcon}
      {children}
      {onClose && (
        <ActionButton action="close" iconOnly size="icon-sm" className="absolute right-2 top-2" onClick={onClose} />
      )}
    </div>
  );
});
Alert.displayName = "Alert";

const AlertTitle = React.forwardRef<
  HTMLParagraphElement,
  React.HTMLAttributes<HTMLHeadingElement>
>(({ className, ...props }, ref) => (
  <h5
    ref={ref}
    className={cn("mb-1 font-semibold leading-none tracking-tight", className)}
    {...props}
  />
));
AlertTitle.displayName = "AlertTitle";

const AlertDescription = React.forwardRef<
  HTMLParagraphElement,
  React.HTMLAttributes<HTMLParagraphElement>
>(({ className, ...props }, ref) => (
  <div
    ref={ref}
    className={cn("text-sm opacity-90 [&_p]:leading-relaxed", className)}
    {...props}
  />
));
AlertDescription.displayName = "AlertDescription";

export { Alert, AlertTitle, AlertDescription };
