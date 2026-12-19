package com.authapp.api;

import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;

// Marks an endpoint that needs a logged-in user with this role or a higher one, so
// Role.user means any logged-in user. AuthInterceptor does the check, and passes the
// user on as the request attribute "user". Endpoints without this are public.
@Target(ElementType.METHOD)
@Retention(RetentionPolicy.RUNTIME)
@interface RequireRole {

	Role value();

}
