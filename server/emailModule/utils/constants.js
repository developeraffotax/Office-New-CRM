 
export const AFFOTAX = {
    name: "AFFOTAX",
    clientId: process.env.CLIENT_ID,
    clientSecret: process.env.CLIENT_SECRET,
    refreshToken: process.env.REFRESH_TOKEN,
    redirectUri: process.env.REDIRECT_URI,
}

export const OUTSOURCE = {
    name: "OUTSOURCE",
    clientId: process.env.OUTSOURCING_CLIENT_ID,
    clientSecret: process.env.OUTSOURCING_CLIENT_SECRET,
    refreshToken: process.env.OUTSOURCING_REFRESH_TOKEN,
    redirectUri: process.env.OUTSOURCING_REDIRECT_URI,
}





export const TRACKED_FIELDS = {
  category: "category_changed",

  userId: "user_changed",

  status: "status_changed",

    leadId: "lead_changed",
  ticketId: "ticket_changed",

  
};



