import { Card, Select } from "./ui.tsx";
import { useBusiness } from "../lib/useBusiness.ts";

export function BusinessSelector() {
  const { businesses, selectedBusinessId, selectBusiness, loading } = useBusiness();

  if (loading || businesses.length <= 1) return null;

  return (
    <Card className="mb-4 p-4">
      <Select
        label="Business"
        value={selectedBusinessId ?? ""}
        onChange={(event) => selectBusiness(event.target.value)}
      >
        {businesses.map((business) => (
          <option key={business.id} value={business.id}>
            {business.name} ({business.status})
          </option>
        ))}
      </Select>
    </Card>
  );
}