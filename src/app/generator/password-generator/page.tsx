import type { Metadata } from "next";
import { PasswordGeneratorTool } from "@/tools/generator/password-generator-tool";

export const metadata: Metadata = {
  title: "Password Generator",
  description: "Create strong cryptographic passwords and Diceware-style passphrases locally.",
};

export default function Page() {
  return <PasswordGeneratorTool />;
}
