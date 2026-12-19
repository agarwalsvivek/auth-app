package com.authapp.api;

// Lowest first: each role can do everything that the ones before it can. The names
// are lowercase because the database and the API's JSON use them as they are.
public enum Role {

	user, support, admin

}
