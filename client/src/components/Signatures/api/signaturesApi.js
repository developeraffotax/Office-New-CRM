import axios from "axios";

const API_URL = process.env.REACT_APP_API_URL;
const BASE_URL = `${API_URL}/api/v1/tickets/signatures`;

export const signaturesApi = {
  list:       (params = {}) => axios.get(BASE_URL, { params }).then(r => r.data),
  get:        (id)          => axios.get(`${BASE_URL}/${id}`).then(r => r.data),
  create:     (body)        => axios.post(BASE_URL, body).then(r => r.data),
  update:     (id, body)    => axios.put(`${BASE_URL}/${id}`, body).then(r => r.data),
  remove:     (id)          => axios.delete(`${BASE_URL}/${id}`).then(r => r.data),
  setDefault: (id)          => axios.post(`${BASE_URL}/${id}/set-default`).then(r => r.data),
  // Replaces the users a signature is assigned to
  assign:     (id, userIds) => axios.put(`${BASE_URL}/${id}/assign`, { userIds }).then(r => r.data),
  // Active users a signature can be assigned to
  users:      ()            => axios.get(`${API_URL}/api/v1/user/get_all/users`).then(r => r.data?.users || []),
};

// The server's own message when it sent one, e.g. "Only an admin can manage signatures"
export const apiError = (err, fallback = "Something went wrong") =>
  err?.response?.data?.error || err?.response?.data?.message || err?.message || fallback;
