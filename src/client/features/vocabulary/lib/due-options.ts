const two = (value: number) => String(value).padStart(2, "0");

/** The "Đặt ngày ôn" choices, each with the date it gives. */
export function dueOptions(now: Date) {
  return (
    [
      ["Hôm nay", 0],
      ["Ngày mai", 1],
      ["Sau 3 ngày", 3],
      ["Sau 1 tuần", 7],
    ] as const
  ).map(([label, days]) => {
    const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() + days);
    return { label, days, date: `${two(date.getDate())}/${two(date.getMonth() + 1)}` };
  });
}
