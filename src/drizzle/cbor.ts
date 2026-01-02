import { decode, encode } from "cbor-x";
import { customType } from "drizzle-orm/sqlite-core";

export function Cbor<T>() {
  return customType<{ data: T; driverData: Buffer }>({
    dataType: () => "blob",
    fromDriver: (value) => decode(value),
    toDriver: (value) => encode(value),
  });
}
