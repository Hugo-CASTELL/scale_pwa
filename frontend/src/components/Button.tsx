import {
  Button as AriaButton,
  type ButtonProps as AriaButtonProps,
} from "react-aria-components";

type Variant = "primary" | "secondary" | "link";

type ButtonProps = Omit<AriaButtonProps, "className"> & {
  variant?: Variant;
  className?: string;
};

const base = [
  "transition duration-150 outline-none",
  "data-[focus-visible]:outline-2 data-[focus-visible]:outline-offset-2 data-[focus-visible]:outline-accent",
  "data-[disabled]:opacity-50",
].join(" ");

const variants: Record<Variant, string> = {
  primary: [
    "w-full rounded-lg bg-accent text-paper py-2 font-semibold",
    "data-[hovered]:bg-accent/90 data-[pressed]:scale-98",
  ].join(" "),
  secondary: "rounded-lg border border-line px-3 py-1 data-[hovered]:bg-field",
  link: "rounded-sm text-accent data-[hovered]:underline data-[disabled]:text-ink-2 data-[disabled]:opacity-100",
};

function Button({ variant = "primary", className, children, ...props }: ButtonProps) {
  return (
    <AriaButton {...props} className={`${base} ${variants[variant]} ${className ?? ""}`}>
      {children}
    </AriaButton>
  );
}

export default Button;
