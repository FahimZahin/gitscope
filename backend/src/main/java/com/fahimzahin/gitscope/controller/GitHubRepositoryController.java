package com.fahimzahin.gitscope.controller;

import com.fahimzahin.gitscope.dto.RepositoryOverview;
import com.fahimzahin.gitscope.service.GitHubRepositoryService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/github/users")
public class GitHubRepositoryController {

    private final GitHubRepositoryService repositoryService;

    public GitHubRepositoryController(GitHubRepositoryService repositoryService) {
        this.repositoryService = repositoryService;
    }

    @GetMapping("/{username}/repositories")
    public RepositoryOverview getRepositories(@PathVariable("username") String username) {
        return repositoryService.getRepositories(username);
    }
}
