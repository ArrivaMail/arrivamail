import { Button, Text } from "react-email";
import { button, Layout } from "./layout";

export default function PasswordReset({ url }: { url: string }) {
  return (
    <Layout preview="Choose a new password." title="Reset your password">
      <Text>Use this button to choose a new password.</Text>
      <Button href={url} style={button}>Reset password</Button>
      <Text>If you did not ask for this, ignore this email. Your password stays the same.</Text>
    </Layout>
  );
}
PasswordReset.PreviewProps = { url: "https://example.com/reset?token=preview" };
