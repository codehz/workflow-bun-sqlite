import { customType } from "drizzle-orm/sqlite-core";

export const boolean = customType<{ data: boolean; driverData: number }>({
  dataType: () => "integer",
  fromDriver: (value) => value === 1,
  toDriver: (value) => (value ? 1 : 0),
});
