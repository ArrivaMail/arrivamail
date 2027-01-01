import { Text } from "react-email";
import { Layout } from "./layout";

export default function Welcome() {
  return (
    <Layout preview="Thanks for signing up." title="Welcome!">
      <Text>Thanks for signing up. Reply to this email and we will read it.</Text>
    </Layout>
  );
}
