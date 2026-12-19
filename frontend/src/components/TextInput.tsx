import { Input, type InputProps } from "react-aria-components";

type TextInputProps = Omit<InputProps, "className"> & { className?: string };

const base = [
  "w-full rounded-lg bg-field border border-line px-3 py-2",
  "placeholder:text-ink-2 outline-none",
  "data-[focused]:outline-2 data-[focused]:outline-offset-2 data-[focused]:outline-accent",
  "data-[disabled]:opacity-50",
].join(" ");

function TextInput({ className, ...props }: TextInputProps) {
  return <Input {...props} className={`${base} ${className ?? ""}`} />;
}

export default TextInput;
