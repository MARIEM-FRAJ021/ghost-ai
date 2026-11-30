export interface Collaborator {
  id: string;
  email: string;
  name: string | null;
  imageUrl: string | null;
}

export interface CollaboratorList {
  role: "owner" | "collaborator";
  collaborators: Collaborator[];
}
