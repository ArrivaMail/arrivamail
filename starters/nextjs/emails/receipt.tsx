import { Hr, Text } from "react-email";
import { Layout } from "./layout";

export default function Receipt({ id, total }: { id: string; total: string }) {
  return (
    <Layout preview={`You paid ${total}.`} title="Thank you for your order">
      <Text>Total paid: <strong>{total}</strong></Text>
      <Text>Questions? Reply to this email and we will help.</Text>
      <Hr />
      <Text style={{ color: "#54687e", fontSize: 13, wordBreak: "break-all" }}>Order {id}</Text>
    </Layout>
  );
}
Receipt.PreviewProps = { id: "cs_test_123", total: "$19.95" };
