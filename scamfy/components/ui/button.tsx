import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

export const buttonVariants = cva(
  "inline-flex items-center justify-center whitespace-nowrap rounded-lg text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 select-none",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground shadow hover:bg-primary/90 active:scale-[0.99]",
        destructive:
          "bg-destructive text-destructive-foreground shadow-sm hover:bg-destructive/90 active:scale-[0.99] dark:bg-red-600 dark:hover:bg-red-600/90",
        outline:
          "border border-border bg-transparent shadow-sm hover:bg-accent hover:text-accent-foreground active:scale-[0.99]",
        secondary:
          "bg-secondary text-secondary-foreground shadow-sm hover:bg-secondary/80 active:scale-[0.99]",
        ghost: "hover:bg-accent hover:text-accent-foreground active:scale-[0.99]",
        link: "text-primary underline-offset-4 hover:underline",
        emergency:
          "bg-risk-critical-border text-risk-critical-text font-bold shadow-md hover:bg-risk-critical-border/90 active:scale-[0.98] border border-red-500",
      },
      size: {
        default: "h-10 px-4 py-2 min-h-[44px]",
        sm: "h-9 rounded-md px-3 text-xs min-h-[36px]",
        lg: "h-12 rounded-lg px-8 text-base min-h-[48px]",
        icon: "h-10 w-10 min-h-[44px] min-w-[44px] p-0",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
  isLoading?: boolean;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      className,
      variant,
      size,
      asChild = false,
      isLoading = false,
      leftIcon,
      rightIcon,
      children,
      disabled,
      ...props
    },
    ref
  ) => {
    const isDisabled = Boolean(disabled || isLoading);

    if (asChild) {
      if (React.isValidElement(children)) {
        const child = children as React.ReactElement<{
          children?: React.ReactNode;
          className?: string;
          onClick?: React.MouseEventHandler;
          onKeyDown?: React.KeyboardEventHandler;
          tabIndex?: number;
          "aria-disabled"?: boolean | "true" | "false";
        }>;
        const childProps = child.props || {};

        const handleDisabledClick = (e: React.MouseEvent) => {
          e.preventDefault();
          e.stopPropagation();
        };

        const handleDisabledKeyDown = (e: React.KeyboardEvent) => {
          if (e.key === "Enter" || e.key === " " || e.key === "Spacebar") {
            e.preventDefault();
            e.stopPropagation();
          }
        };

        const content = isLoading ? (
          <>
            <Loader2 className="mr-2 h-4 w-4 animate-spin motion-reduce:animate-none" />
            <span>{childProps.children}</span>
          </>
        ) : (
          <>
            {leftIcon && <span className="mr-2 inline-flex items-center">{leftIcon}</span>}
            {childProps.children}
            {rightIcon && <span className="ml-2 inline-flex items-center">{rightIcon}</span>}
          </>
        );

        if (isDisabled) {
          return (
            <Slot
              className={cn(
                buttonVariants({ variant, size, className }),
                "pointer-events-none opacity-50 cursor-not-allowed"
              )}
              ref={ref}
              aria-busy={isLoading || undefined}
              aria-disabled="true"
              tabIndex={-1}
              {...props}
              onClick={handleDisabledClick}
              onKeyDown={handleDisabledKeyDown}
            >
              {React.cloneElement(child, {
                "aria-disabled": "true",
                tabIndex: -1,
                onClick: handleDisabledClick,
                onKeyDown: handleDisabledKeyDown,
                children: content,
              })}
            </Slot>
          );
        }

        return (
          <Slot
            className={cn(buttonVariants({ variant, size, className }))}
            ref={ref}
            aria-busy={isLoading || undefined}
            {...props}
          >
            {React.cloneElement(child, undefined, content)}
          </Slot>
        );
      }

      return (
        <Slot
          className={cn(
            buttonVariants({ variant, size, className }),
            isDisabled && "pointer-events-none opacity-50 cursor-not-allowed"
          )}
          ref={ref}
          aria-busy={isLoading || undefined}
          aria-disabled={isDisabled ? "true" : undefined}
          tabIndex={isDisabled ? -1 : undefined}
          {...props}
        >
          {children}
        </Slot>
      );
    }

    return (
      <button
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        disabled={isDisabled}
        aria-busy={isLoading || undefined}
        aria-disabled={isDisabled ? "true" : undefined}
        {...props}
      >
        {isLoading ? (
          <>
            <Loader2 className="mr-2 h-4 w-4 animate-spin motion-reduce:animate-none" />
            <span>{children}</span>
          </>
        ) : (
          <>
            {leftIcon && <span className="mr-2 inline-flex items-center">{leftIcon}</span>}
            {children}
            {rightIcon && <span className="ml-2 inline-flex items-center">{rightIcon}</span>}
          </>
        )}
      </button>
    );
  }
);
Button.displayName = "Button";
