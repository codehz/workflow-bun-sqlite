import { customType } from "drizzle-orm/sqlite-core";

export function textEnum<V extends string[]>(
  typeName: string,
  enumObj: V,
  message?: string,
) {
  return customType<{ data: V[number]; driverData: string }>({
    dataType() {
      return "text";
    },
    toDriver(value: string): string {
      const values = Object.values(enumObj);
      if (!values.includes(value))
        throw Error(
          message ??
            `Invalid value for type ${typeName}. Expected:${values.join(
              ",",
            )} | Found:${value}`,
        );
      return value;
    },
  });
}
