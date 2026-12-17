import { useMutation } from "@tanstack/react-query";
import { createInvite } from "../api";

export const useCreateInviteMutation = () => useMutation({ mutationFn: (startedOn: string) => createInvite(startedOn) });
