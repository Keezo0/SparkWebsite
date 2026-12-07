import { queryOptions } from "@tanstack/react-query";
import { api, unwrap } from "@/shared/api/client";

export const artistKeys = {
  profile: (username: string) => ["artist", username] as const,
  portfolio: (username: string) => ["artist", username, "portfolio"] as const,
  reviews: (username: string) => ["artist", username, "reviews"] as const,
  tos: (username: string) => ["artist", username, "tos"] as const,
};

export const artistProfileQuery = (username: string) =>
  queryOptions({
    queryKey: artistKeys.profile(username),
    queryFn: () => unwrap(api.GET("/artists/{username}", { params: { path: { username } } })),
  });
